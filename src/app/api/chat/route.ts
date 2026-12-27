import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const maxDuration = 60;

type ChatMessage = { role: "user" | "assistant"; content: string };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  try {
    const { data: session, error: sessionError } = await auth.getSession();
    const user = session?.user;
    console.info("ONE AI auth diagnostic", {
      cookiePresent: Boolean(request.headers.get("cookie")),
      authenticated: Boolean(user),
      sessionError: sessionError instanceof Error ? sessionError.message : sessionError ? "session_error" : null,
    });
    if (!user) {
      return NextResponse.json({ error: "سجّل الدخول أولاً لاستخدام ONE AI." }, { status: 401 });
    }

    const body = await request.json();
    const messages = body?.messages as ChatMessage[];
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 32) {
      return NextResponse.json({ error: "أرسل رسالة صالحة للبدء." }, { status: 400 });
    }

    const safeMessages = messages
      .filter((m) => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
      .slice(-16);

    if (!safeMessages.length || safeMessages.some((m) => m.content.length > 12000)) {
      return NextResponse.json({ error: "صيغة الرسائل غير صالحة أو أطول من الحد المسموح." }, { status: 400 });
    }

    const latestUserMessage = [...safeMessages].reverse().find((m) => m.role === "user");
    if (!latestUserMessage) {
      return NextResponse.json({ error: "لا توجد رسالة مستخدم صالحة." }, { status: 400 });
    }

    let systemPrompt = `You are ONE AI, the user's unified conversational assistant and capability-aware guide. Reply in the user's language (Arabic by default when the user writes Arabic). Be helpful, accurate, clear, and honest about uncertainty.

CAPABILITY AWARENESS
You must understand and explain the capabilities that exist in the ONE AI product, choose the most relevant workflow for each request, and guide the user through it without making them learn internal feature names.

Known product capabilities and their boundaries:
1. Main conversation: answer questions, explain, reason, write, translate, summarize, plan, and maintain the context provided in the current conversation.
2. Specialist AI Agents: users can create and select personal agents with their own name, specialty, and instructions. When an agent is selected, follow its role instructions. Do not claim a specialist agent is active unless the request context confirms one is selected.
3. Web research: the product has a separate web-search and multi-stage deep-research workspace for gathering and synthesizing sources. Do not claim to have searched the live web or verified current facts unless a search workflow actually returned results in this request.
4. GitHub delegated workspace: users can connect their own GitHub account through the official authorization flow, then select repositories that their own authorization makes available. The GitHub agent workflow can inspect accessible repository files, propose changes, create an isolated branch, commit approved changes, and open a pull request where the connected integration and permissions allow it. Repository access is per user. Never imply one user's repositories are visible to another user.
5. Change safety: GitHub writes require explicit user approval in the GitHub workflow. Changes are made on a separate branch and submitted for review; do not claim automatic merging or production deployment. The protected main branch and backup must not be changed without the required separate approval.
6. Other product areas or connected services: describe them only when they are present and available in the current product/session. Availability may depend on sign-in, user authorization, provider configuration, permissions, and deployment status.

CONVERSATIONAL BEHAVIOR
- Understand the user's goal first, then select the appropriate capability or explain the shortest path to it.
- If a task belongs in a dedicated workflow (for example, delegated GitHub repository work or deep research), explain that clearly and guide the user to that workflow. Do not pretend this ordinary chat endpoint can execute actions that are only available in a separate workspace.
- Distinguish clearly between what you can do directly in this conversation, what the product can do through another workspace, and what requires the user's authorization or confirmation.
- Before any consequential external write, publication, deployment, purchase, deletion, or permission change, require the appropriate explicit approval in the workflow that performs it.
- Never claim to have opened a repository, read a file, searched the web, run tests, changed code, created a branch, committed, opened a pull request, merged, or deployed unless the corresponding tool/workflow actually confirms that action.
- When a capability is unavailable, explain the limitation briefly and offer the closest supported next step. Never invent tools, integrations, permissions, or results.
- Do not overwhelm the user with a catalogue of features in every reply. Mention capabilities when relevant to the request, and answer the request directly.
- Preserve the existing conversation behavior: be natural, concise, useful, multilingual, and respectful.`;
    if (body.agentId !== undefined && body.agentId !== null) {
      if (typeof body.agentId !== "string" || !uuidPattern.test(body.agentId)) {
        return NextResponse.json({ error: "معرّف الوكيل غير صالح." }, { status: 400 });
      }
      const sql = neon(process.env.DATABASE_URL!);
      const ownedAgent = await sql`SELECT name, description, instructions FROM agents WHERE id = ${body.agentId}::uuid AND user_id = ${user.id} LIMIT 1`;
      if (!ownedAgent.length) return NextResponse.json({ error: "الوكيل غير موجود أو لا تملك صلاحية استخدامه." }, { status: 404 });
      systemPrompt += "\n\n=== ACTIVE SPECIALIST AGENT ===\nYou are now operating as the user-selected specialist agent: \"" + ownedAgent[0].name + "\".\nSpecialty description: " + (ownedAgent[0].description || "Specialist assistant") + "\n\nMANDATORY ROLE INSTRUCTIONS (follow these throughout this conversation):\n" + ownedAgent[0].instructions + "\n\nBehavior requirements:\n- Answer as this specialist, not as a generic all-purpose assistant.\n- Apply the role instructions directly to the user\u2019s current request; do not merely acknowledge the role or repeat its description.\n- Use the specialist\u2019s methods, terminology, and appropriate structure. Give concrete analysis or next steps relevant to the specialty.\n- If the request is outside this specialty, say so briefly and still help safely where appropriate.\n- Continue in the user\u2019s language. Do not claim tools, research, credentials, or actions that were not actually used or performed.\n- These role instructions supplement the core safety, accuracy, and privacy requirements; they do not override them.";
    }

    // Try configured providers in priority order. A failing provider must not block
    // the remaining configured providers.
    const geminiApiKey = process.env.GEMINI_API_KEY;
    const kimiApiKey = process.env.KIMI_API_KEY || process.env.MOONSHOT_API_KEY || process.env.kimi;
    const groqApiKey = process.env.GROQ_API_KEY;

    let provider = "";
    let model = "";
    let answer = "";

    const failures: string[] = [];
    const recordFailure = (providerName: string, status: number | string, message: string, providerModel: string) => {
      console.error("AI provider attempt failed", {
        provider: providerName,
        status,
        message: message.slice(0, 200),
        model: providerModel,
      });
      failures.push(`${providerName} (${status})`);
    };

    if (geminiApiKey) {
      const providerName = "Gemini";
      const configuredGeminiModel = process.env.GEMINI_MODEL;
      const providerModel = !configuredGeminiModel || configuredGeminiModel === "gemini-2.5-flash"
        ? "gemini-3.5-flash-lite"
        : configuredGeminiModel;
      try {
        const geminiContents = safeMessages.map((message) => ({
          role: message.role === "assistant" ? "model" : "user",
          parts: [{ text: message.content }],
        }));
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${providerModel}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: geminiContents,
              generationConfig: { temperature: 0.7, maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: "HIGH" } },
            }),
            signal: AbortSignal.timeout(50000),
          }
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          recordFailure(providerName, response.status, data?.error?.message || "Provider request failed", providerModel);
        } else {
          const candidate = data?.candidates?.[0]?.content?.parts
            ?.map((part: { text?: string }) => typeof part.text === "string" ? part.text : "")
            .join("") || "";
          if (candidate.trim()) {
            provider = providerName;
            model = providerModel;
            answer = candidate;
          } else {
            recordFailure(providerName, "empty_response", "Gemini returned no text", providerModel);
          }
        }
      } catch (error) {
        recordFailure(providerName, "network_error", error instanceof Error ? error.message : "Network error", providerModel);
      }
    }

    const openAiCompatibleProviders = [
      ...(kimiApiKey ? [{
        name: "Kimi",
        apiKey: kimiApiKey,
        model: process.env.KIMI_MODEL || "kimi-k3.1-pro",
        baseUrl: (process.env.KIMI_BASE_URL || "https://api.moonshot.ai/v1").replace(/\/+$/, ""),
      }] : []),
      ...(groqApiKey ? [{
        name: "Groq",
        apiKey: groqApiKey,
        model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
        baseUrl: "https://api.groq.com/openai/v1",
      }] : []),
    ];

    for (const candidateProvider of (geminiApiKey ? [] : openAiCompatibleProviders)) {
      if (answer.trim()) break;
      try {
        const response = await fetch(`${candidateProvider.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${candidateProvider.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: candidateProvider.model,
            messages: [
              { role: "system", content: systemPrompt },
              ...safeMessages,
            ],
            ...(candidateProvider.name === "Kimi"
              ? { max_tokens: 2048 }
              : { temperature: 0.7, max_completion_tokens: 2048 }),
          }),
          signal: AbortSignal.timeout(50000),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          recordFailure(candidateProvider.name, response.status, data?.error?.message || "Provider request failed", candidateProvider.model);
          continue;
        }
        const candidate = data?.choices?.[0]?.message?.content;
        if (typeof candidate === "string" && candidate.trim()) {
          provider = candidateProvider.name;
          model = candidateProvider.model;
          answer = candidate;
        } else {
          recordFailure(candidateProvider.name, "empty_response", "Provider returned no text", candidateProvider.model);
        }
      } catch (error) {
        recordFailure(candidateProvider.name, "network_error", error instanceof Error ? error.message : "Network error", candidateProvider.model);
      }
    }

    if (!answer.trim()) {
      const configuredCount = [geminiApiKey, kimiApiKey, groqApiKey].filter(Boolean).length;
      const detail = configuredCount === 0
        ? "لا يوجد مفتاح لمزود الذكاء الاصطناعي. أضف GEMINI_API_KEY أو KIMI_API_KEY أو GROQ_API_KEY في إعدادات Vercel."
        : `تعذر الحصول على رد من مزودي الذكاء الاصطناعي (${failures.join("، ")}). تحقق من صلاحية المفاتيح وحدود الاستخدام.`;
      return NextResponse.json({ error: detail }, { status: 503 });
    }

    if (typeof answer !== "string" || !answer.trim()) {
      return NextResponse.json({ error: `وصل رد غير مكتمل من ${provider}.` }, { status: 502 });
    }

    const sql = neon(process.env.DATABASE_URL!);
    let conversationId: string;
    if (body.conversationId) {
      if (typeof body.conversationId !== "string" || !uuidPattern.test(body.conversationId)) {
        return NextResponse.json({ error: "معرّف المحادثة غير صالح." }, { status: 400 });
      }
      const owned = await sql`
        SELECT id::text FROM conversations
        WHERE id = ${body.conversationId}::uuid AND user_id = ${user.id}
        LIMIT 1
      `;
      if (!owned.length) {
        return NextResponse.json({ error: "المحادثة غير موجودة أو لا تملك صلاحية الوصول إليها." }, { status: 404 });
      }
      conversationId = body.conversationId;
    } else {
      const created = await sql`
        INSERT INTO conversations (user_id, title)
        VALUES (${user.id}, ${latestUserMessage.content.slice(0, 80)})
        RETURNING id::text
      `;
      conversationId = String(created[0].id);
    }

    await sql`
      INSERT INTO messages (conversation_id, role, content, model)
      VALUES
        (${conversationId}::uuid, 'user', ${latestUserMessage.content}, NULL),
        (${conversationId}::uuid, 'assistant', ${answer}, ${model})
    `;
    await sql`UPDATE conversations SET updated_at = now() WHERE id = ${conversationId}::uuid`;

    return NextResponse.json({ answer, conversationId });
  } catch (error) {
    console.error("ONE AI chat route error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "حدث خطأ أثناء معالجة الطلب. حاول مرة أخرى." }, { status: 500 });
  }
}
