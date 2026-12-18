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
    const key = process.env.AI_GATEWAY_API_KEY;
    if (!key) return NextResponse.json({ error: "خدمة الذكاء الاصطناعي غير مهيأة حالياً." }, { status: 503 });

    const response = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "moonshotai/kimi-k2.5",
        messages: [
          { role: "system", content: "You are ONE AI, a helpful, accurate, multilingual assistant. Reply in the user's language. Be clear about uncertainty and never claim to have performed actions you did not perform." },
          ...safeMessages
        ],
        temperature: 0.7
      }),
      signal: AbortSignal.timeout(50000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("AI Gateway request failed:", response.status, data?.error?.code || "upstream_error");
      return NextResponse.json({ error: response.status === 402 ? "خدمة الذكاء الاصطناعي تتطلب تفعيل الفوترة في AI Gateway." : "تعذر الحصول على رد من خدمة الذكاء الاصطناعي." }, { status: response.status === 402 ? 503 : 502 });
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
