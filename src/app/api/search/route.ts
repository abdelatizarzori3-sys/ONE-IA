import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });

    const body = await request.json();
    const query = typeof body?.query === "string" ? body.query.trim() : "";
    if (!query || query.length > 2000) {
      return NextResponse.json({ error: "اكتب سؤال بحث صالحاً (حتى 2,000 حرف)." }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "البحث على الويب غير مهيأ بعد. يلزم تفعيل GEMINI_API_KEY." }, { status: 503 });
    }

    const model = process.env.WEB_SEARCH_MODEL || "gemini-3.5-flash-lite";
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tools: [{ google_search: {} }],
          contents: [{ role: "user", parts: [{ text: `ابحث على الويب عن الموضوع التالي، ثم قدم خلاصة دقيقة وحديثة باللغة نفسها التي كُتب بها السؤال. ميّز الحقائق عن الاستنتاجات، وأشر إلى أي نقص في المصادر. السؤال: ${query}` }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 3000 }
        }),
        signal: AbortSignal.timeout(50000)
      }
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("ONE AI web search provider error", { status: response.status, message: data?.error?.message || "Provider request failed" });
      return NextResponse.json({ error: "تعذر تنفيذ البحث الآن. تحقق من صلاحية خدمة Gemini أو حاول لاحقاً." }, { status: 502 });
    }

    const candidate = data?.candidates?.[0];
    const answer = candidate?.content?.parts?.map((part: { text?: string }) => typeof part.text === "string" ? part.text : "").join("") || "";
    if (!answer.trim()) return NextResponse.json({ error: "لم تصل نتائج بحث قابلة للعرض." }, { status: 502 });

    const chunks = candidate?.groundingMetadata?.groundingChunks || [];
    const sources = chunks.map((chunk: { web?: { uri?: string; title?: string } }) => ({
      url: typeof chunk?.web?.uri === "string" ? chunk.web.uri : "",
      title: typeof chunk?.web?.title === "string" ? chunk.web.title : ""
    })).filter((source: { url: string }) => /^https?:\/\//i.test(source.url))
      .filter((source: { url: string }, index: number, all: { url: string }[]) => all.findIndex(item => item.url === source.url) === index)
      .slice(0, 10);

    return NextResponse.json({ answer, sources, model });
  } catch (error) {
    console.error("ONE AI web search route error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "حدث خطأ أثناء البحث. حاول مرة أخرى." }, { status: 500 });
  }
}
