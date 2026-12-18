import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

type ChatMessage = { role: "user" | "assistant" | "system"; content: string };

export async function POST(request: NextRequest) {
  try {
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
            content: "You are ONE AI, a helpful, accurate, multilingual assistant. Reply in the user's language. Be clear about uncertainty and never claim to have performed actions you did not perform."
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

    return NextResponse.json({ answer, conversationId: body.conversationId ?? null });
  } catch (error) {
    console.error("Groq chat route error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "حدث خطأ أثناء معالجة الطلب. حاول مرة أخرى." }, { status: 500 });
  }
}
