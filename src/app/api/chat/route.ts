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

    // Vercel deployments receive an OIDC token automatically. Prefer it over a
    // manually managed API key; retain the key as a fallback for non-Vercel use.
    const credential = process.env.VERCEL_OIDC_TOKEN || process.env.AI_GATEWAY_API_KEY;
    if (!credential) {
      return NextResponse.json({ error: "مصادقة خدمة الذكاء الاصطناعي غير مهيأة على الخادم." }, { status: 503 });
    }

    const model = process.env.AI_GATEWAY_MODEL || "moonshotai/kimi-k2.5";
    const response = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credential}`,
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
      const gatewayCode = typeof data?.error?.code === "string" ? data.error.code : "";
      const gatewayMessage = typeof data?.error?.message === "string" ? data.error.message : "";
      const actionUrl = typeof data?.error?.action_url === "string" ? data.error.action_url : "";
      console.error("AI Gateway rejected chat request", {
        status: response.status,
        code: gatewayCode || "unspecified",
        message: gatewayMessage.slice(0, 240),
        model,
        auth: process.env.VERCEL_OIDC_TOKEN ? "oidc" : "api_key"
      });

      if (gatewayCode === "customer_verification_required" && actionUrl) {
        return NextResponse.json({
          error: "تتطلب خدمة الذكاء الاصطناعي تأكيد وسيلة الدفع في حساب Vercel.",
          actionUrl
        }, { status: 403 });
      }
      if (response.status === 401) {
        return NextResponse.json({ error: "فشلت مصادقة خدمة الذكاء الاصطناعي. تحقق من إعدادات Vercel." }, { status: 502 });
      }
      if (response.status === 402) {
        return NextResponse.json({ error: "رصيد AI Gateway غير كافٍ أو تم بلوغ حد الإنفاق." }, { status: 503 });
      }
      if (response.status === 429) {
        return NextResponse.json({ error: "طلبات الذكاء الاصطناعي كثيرة حالياً. انتظر قليلاً ثم أعد المحاولة." }, { status: 429 });
      }
      return NextResponse.json({
        error: gatewayCode
          ? `رفضت بوابة الذكاء الاصطناعي الطلب (${gatewayCode}).`
          : "رفضت بوابة الذكاء الاصطناعي الطلب. راجع إعدادات المصادقة والفوترة."
      }, { status: 502 });
    }

    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      return NextResponse.json({ error: "وصل رد غير مكتمل من خدمة الذكاء الاصطناعي." }, { status: 502 });
    }

    return NextResponse.json({ answer, conversationId: body.conversationId ?? null });
  } catch (error) {
    console.error("Chat route error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "حدث خطأ أثناء معالجة الطلب. حاول مرة أخرى." }, { status: 500 });
  }
}
