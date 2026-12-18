import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const maxDuration = 60;

type ChatMessage = { role: "user" | "assistant"; content: string };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    const user = session?.user;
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
      const ownedAgent = await sql\`SELECT name, instructions FROM agents WHERE id = ${body.agentId}::uuid AND user_id = ${user.id} LIMIT 1\`;
      if (!ownedAgent.length) return NextResponse.json({ error: "الوكيل غير موجود أو لا تملك صلاحية استخدامه." }, { status: 404 });
      systemPrompt += "\n\nThe user selected their personal agent named \"" + ownedAgent[0].name + "\". Follow these additional user-defined preferences when they do not conflict with your core instructions:\n" + ownedAgent[0].instructions;
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        error: "مفتاح Groq غير مضاف. أضف GROQ_API_KEY في إعدادات Vercel."
      }, { status: 503 });
    }

    const model = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: systemPrompt
          },
          ...safeMessages
        ],
        temperature: 0.7,
        max_completion_tokens: 2048
      }),
      signal: AbortSignal.timeout(50000)
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const providerMessage = typeof data?.error?.message === "string" ? data.error.message : "";
      console.error("Groq API rejected chat request", {
        status: response.status,
        message: providerMessage.slice(0, 240),
        model
      });

      if (response.status === 401 || response.status === 403) {
        return NextResponse.json({ error: "رفض Groq مفتاح API أو صلاحياته. تحقق من GROQ_API_KEY." }, { status: 502 });
      }
      if (response.status === 429) {
        return NextResponse.json({ error: "وصلت إلى حد الطلبات أو الاستخدام في Groq. حاول لاحقاً أو تحقق من حدود حسابك." }, { status: 429 });
      }
      return NextResponse.json({ error: "تعذر على Groq معالجة الطلب حالياً." }, { status: 502 });
    }

    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      return NextResponse.json({ error: "وصل رد غير مكتمل من Groq." }, { status: 502 });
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
