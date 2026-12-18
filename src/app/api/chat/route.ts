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

    let systemPrompt = "You are ONE AI, a helpful, accurate, multilingual assistant. Reply in the user's language. Be clear about uncertainty and never claim to have performed actions you did not perform.";
    if (body.agentId !== undefined && body.agentId !== null) {
      if (typeof body.agentId !== "string" || !uuidPattern.test(body.agentId)) {
        return NextResponse.json({ error: "معرّف الوكيل غير صالح." }, { status: 400 });
      }
      const sql = neon(process.env.DATABASE_URL!);
      const ownedAgent = await sql`SELECT name, instructions FROM agents WHERE id = ${body.agentId}::uuid AND user_id = ${user.id} LIMIT 1`;
      if (!ownedAgent.length) return NextResponse.json({ error: "الوكيل غير موجود أو لا تملك صلاحية استخدامه." }, { status: 404 });
      systemPrompt += "\n\nThe user selected their personal agent named \"" + ownedAgent[0].name + "\". Follow these additional user-defined preferences when they do not conflict with your core instructions:\n" + ownedAgent[0].instructions;
    }

    // Prefer Gemini when configured; retain Kimi and Groq as compatibility fallbacks.
    const geminiApiKey = process.env.GEMINI_API_KEY;
    const kimiApiKey = process.env.KIMI_API_KEY || process.env.MOONSHOT_API_KEY || process.env.kimi;
    const groqApiKey = process.env.GROQ_API_KEY;

    let provider = "";
    let model = "";
    let answer = "";

    if (geminiApiKey) {
      provider = "Gemini";
      // Gemini has retired gemini-2.5-flash for some new users.
      // Migrate that old setting to the currently recommended lightweight model.
      const configuredGeminiModel = process.env.GEMINI_MODEL;
      model = !configuredGeminiModel || configuredGeminiModel === "gemini-2.5-flash"
        ? "gemini-3.5-flash-lite"
        : configuredGeminiModel;
      const geminiContents = safeMessages.map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }]
      }));
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: geminiContents,
            generationConfig: { temperature: 0.7, maxOutputTokens: 2048 }
          }),
          signal: AbortSignal.timeout(50000)
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const providerMessage = typeof data?.error?.message === "string" ? data.error.message : "";
        console.error("AI provider rejected chat request", {
          provider,
          status: response.status,
          message: providerMessage.slice(0, 240),
          model
        });
        if (response.status === 401 || response.status === 403 || response.status === 400) {
          return NextResponse.json({ error: "رفض Gemini المفتاح أو الطلب. تحقق من صلاحية المفتاح وإعدادات النموذج." }, { status: 502 });
        }
        if (response.status === 429) {
          return NextResponse.json({ error: "وصلت إلى حد الاستخدام لدى Gemini. تحقق من حدود حسابك وحاول لاحقاً." }, { status: 429 });
        }
        if (response.status === 404) {
          return NextResponse.json({ error: "نموذج Gemini المحدد غير متاح. حدّث إعداد GEMINI_MODEL إلى نموذج مدعوم." }, { status: 502 });
        }
        return NextResponse.json({ error: "تعذر على Gemini معالجة الطلب حالياً." }, { status: 502 });
      }
      answer = data?.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => typeof part.text === "string" ? part.text : "")
        .join("") || "";
    } else {
      const useKimi = Boolean(kimiApiKey);
      const apiKey = kimiApiKey || groqApiKey;
      if (!apiKey) {
        return NextResponse.json({
          error: "لا يوجد مفتاح لمزود الذكاء الاصطناعي. أضف GEMINI_API_KEY أو مفتاح Kimi أو GROQ_API_KEY في إعدادات Vercel."
        }, { status: 503 });
      }

      provider = useKimi ? "Kimi" : "Groq";
      model = useKimi
        ? (process.env.KIMI_MODEL || "kimi-k3.1-pro")
        : (process.env.GROQ_MODEL || "openai/gpt-oss-20b");
      const baseUrl = useKimi
        ? (process.env.KIMI_BASE_URL || "https://api.moonshot.ai/v1").replace(/\/+$/, "")
        : "https://api.groq.com/openai/v1";
      const completionBody = {
        model,
        messages: [
          { role: "system", content: systemPrompt },
          ...safeMessages
        ],
        ...(useKimi ? { max_tokens: 2048 } : { temperature: 0.7, max_completion_tokens: 2048 })
      };

      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(completionBody),
        signal: AbortSignal.timeout(50000)
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const providerMessage = typeof data?.error?.message === "string" ? data.error.message : "";
        console.error("AI provider rejected chat request", {
          provider,
          status: response.status,
          message: providerMessage.slice(0, 240),
          model
        });

        if (response.status === 401 || response.status === 403) {
          return NextResponse.json({ error: `رفض ${provider} مفتاح API أو صلاحياته. تحقق من إعدادات المفتاح.` }, { status: 502 });
        }
        if (response.status === 429) {
          return NextResponse.json({ error: `وصلت إلى حد الطلبات أو الاستخدام لدى ${provider}. حاول لاحقاً أو تحقق من حدود حسابك.` }, { status: 429 });
        }
        return NextResponse.json({ error: `تعذر على ${provider} معالجة الطلب حالياً.` }, { status: 502 });
      }

      answer = data?.choices?.[0]?.message?.content || "";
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
