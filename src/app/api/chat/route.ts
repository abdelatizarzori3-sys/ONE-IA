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

    const safeMessages = messages.filter((m) =>
      m && ["user", "assistant"].includes(m.role) && typeof m.content === "string"
    ).slice(-16);

    if (!safeMessages.length || safeMessages.some((m) => m.content.length > 12000)) {
      return NextResponse.json({ error: "صيغة الرسائل غير صالحة أو أطول من الحد المسموح." }, { status: 400 });
    }

    const apiKey = process.env.KIMI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        error: "مفتاح Kimi غير مضاف بعد. أضف KIMI_API_KEY في إعدادات Vercel."
      }, { status: 503 });
    }

    const model = process.env.KIMI_MODEL || "kimi-k3.1-pro";
    const response = await fetch("https://api.moonshot.ai/v1/chat/completions", {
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
        temperature: 0.7
      }),
      signal: AbortSignal.timeout(50000)
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const providerMessage = typeof data?.error?.message === "string" ? data.error.message : "";
      const providerMessageLower = providerMessage.toLowerCase();
      console.error("Kimi API rejected chat request", {
        status: response.status,
        message: providerMessage.slice(0, 240),
        model
      });

      if (response.status === 401 || response.status === 403) {
        return NextResponse.json({ error: "رفضت Kimi المفتاح أو صلاحية الحساب. تحقق من مفتاح KIMI_API_KEY وحالة الحساب." }, { status: 502 });
      }
      if (
        response.status === 402 ||
        (response.status === 429 &&
          (providerMessageLower.includes("insufficient balance") ||
           providerMessageLower.includes("account") && providerMessageLower.includes("suspended") ||
           providerMessageLower.includes("recharge")))
      ) {
        return NextResponse.json({
          error: "حساب Moonshot/Kimi موقوف مؤقتاً بسبب عدم كفاية الرصيد. أضف رصيداً أو فعّل الفوترة من لوحة Moonshot، ثم أعد المحاولة."
        }, { status: 402 });
      }
      if (response.status === 429) {
        return NextResponse.json({ error: "طلبات Kimi كثيرة حالياً. انتظر قليلاً ثم أعد المحاولة." }, { status: 429 });
      }
      return NextResponse.json({ error: "تعذر على Kimi معالجة الطلب حالياً." }, { status: 502 });
    }

    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      return NextResponse.json({ error: "وصل رد غير مكتمل من Kimi." }, { status: 502 });
    }

    return NextResponse.json({ answer, conversationId: body.conversationId ?? null });
  } catch (error) {
    console.error("Kimi chat route error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "حدث خطأ أثناء معالجة الطلب. حاول مرة أخرى." }, { status: 500 });
  }
}
