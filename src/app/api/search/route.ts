import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { fetchExternal, isTorEnabled } from "@/lib/privacy/tor";

export const runtime = "nodejs";
export const maxDuration = 60;

type Source = { url: string; title: string };

function uniqueSources(items: Source[]): Source[] {
  return items.filter((item, index, all) =>
    /^https?:\/\//i.test(item.url) && all.findIndex(other => other.url === item.url) === index
  ).slice(0, 10);
}

async function tavilyFallback(apiKey: string, query: string) {
  const response = await fetchExternal("https://api.tavily.com/search", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      query: `${query}. قدم خلاصة دقيقة وحديثة باللغة نفسها التي كُتب بها السؤال، وميّز الحقائق عن الاستنتاجات.`,
      topic: "general",
      search_depth: "basic",
      max_results: 8,
      include_answer: "advanced",
      include_raw_content: false,
      safe_search: true
    }),
    signal: AbortSignal.timeout(25000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data?.detail === "string" ? data.detail : `Tavily request failed (${response.status})`);
  const sources = uniqueSources((Array.isArray(data?.results) ? data.results : []).map((item: any) => ({
    url: typeof item?.url === "string" ? item.url : "",
    title: typeof item?.title === "string" ? item.title : ""
  })));
  const answer = typeof data?.answer === "string" ? data.answer.trim() : "";
  const snippets = (Array.isArray(data?.results) ? data.results : [])
    .map((item: any) => typeof item?.content === "string" ? item.content.trim() : "")
    .filter(Boolean).slice(0, 8);
  const text = answer || snippets.join("\\n\\n");
  if (!text.trim()) throw new Error("Tavily returned no usable results");
  return { answer: text, sources, provider: "tavily" as const };
}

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
    const tavilyKey = process.env.TAVILY_API_KEY;
    const model = process.env.WEB_SEARCH_MODEL || "gemini-3.5-flash-lite";
    let primaryError: unknown = null;

    if (apiKey) {
      try {
        const response = await fetchExternal(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tools: [{ google_search: {} }],
              contents: [{ role: "user", parts: [{ text: `ابحث على الويب عن الموضوع التالي، ثم قدم خلاصة دقيقة وحديثة باللغة نفسها التي كُتب بها السؤال. ميّز الحقائق عن الاستنتاجات، وأشر إلى أي نقص في المصادر. السؤال: ${query}` }] }],
              generationConfig: { temperature: 0.2, maxOutputTokens: 3000 }
            }),
            signal: AbortSignal.timeout(35000)
          }
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data?.error?.message || `Gemini request failed (${response.status})`);
        const candidate = data?.candidates?.[0];
        const answer = candidate?.content?.parts?.map((part: { text?: string }) => typeof part.text === "string" ? part.text : "").join("") || "";
        if (!answer.trim()) throw new Error("Gemini returned no usable answer");
        const chunks = candidate?.groundingMetadata?.groundingChunks || [];
        const sources = uniqueSources(chunks.map((chunk: { web?: { uri?: string; title?: string } }) => ({
          url: typeof chunk?.web?.uri === "string" ? chunk.web.uri : "",
          title: typeof chunk?.web?.title === "string" ? chunk.web.title : ""
        })));
        return NextResponse.json({ answer, sources, model, provider: "gemini", privacy: { tor: isTorEnabled() } });
      } catch (error) {
        primaryError = error;
        console.warn("ONE AI live search Gemini provider failed; trying fallback.", error instanceof Error ? error.message : "unknown");
      }
    } else {
      primaryError = new Error("GEMINI_API_KEY is not configured");
    }

    if (tavilyKey) {
      try {
        return NextResponse.json({ ...(await tavilyFallback(tavilyKey, query)), model: "tavily-search", fallback: true, privacy: { tor: isTorEnabled() } });
      } catch (error) {
        console.error("ONE AI live search Tavily fallback failed:", error instanceof Error ? error.message : "unknown");
      }
    }

    if (!apiKey && !tavilyKey) {
      return NextResponse.json({ error: "البحث على الويب غير مهيأ. أضف GEMINI_API_KEY أو TAVILY_API_KEY في إعدادات Vercel." }, { status: 503 });
    }
    console.error("ONE AI live search providers unavailable:", primaryError instanceof Error ? primaryError.message : "unknown");
    return NextResponse.json({ error: "تعذر تنفيذ البحث الآن. تحقق من حصة Gemini أو إعداد Tavily ثم حاول مجدداً." }, { status: 502 });
  } catch (error) {
    console.error("ONE AI web search route error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "حدث خطأ أثناء البحث. حاول مرة أخرى." }, { status: 500 });
  }
}
