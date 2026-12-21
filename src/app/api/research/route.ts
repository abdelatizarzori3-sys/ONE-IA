import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const maxDuration = 60;

type WebSource = { title: string; url: string };

function extract(result: any) {
  const candidate = result?.candidates?.[0];
  const text = candidate?.content?.parts?.map((part: { text?: string }) => typeof part.text === "string" ? part.text : "").join("") || "";
  const chunks = candidate?.groundingMetadata?.groundingChunks || [];
  const sources: WebSource[] = chunks.map((chunk: any) => ({
    title: typeof chunk?.web?.title === "string" ? chunk.web.title : "",
    url: typeof chunk?.web?.uri === "string" ? chunk.web.uri : ""
  })).filter((item: WebSource) => item.url.startsWith("https://") || item.url.startsWith("http://"));
  return { text, sources };
}

async function groundedSearch(apiKey: string, model: string, query: string, angle: string) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tools: [{ google_search: {} }],
        contents: [{ role: "user", parts: [{ text: `أجرِ بحثاً موثقاً على الويب حول: ${query}. زاوية البحث: ${angle}. ركز على الحقائق والأرقام والتواريخ، واذكر التباينات بين المصادر ولا تخترع معلومات.` }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 1800 }
      }),
      signal: AbortSignal.timeout(26000)
    }
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || "Research provider failed");
  const parsed = extract(data);
  if (!parsed.text.trim()) throw new Error("No research findings returned");
  return parsed;
}

export async function POST(request: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });

    const body = await request.json();
    const query = typeof body?.query === "string" ? body.query.trim() : "";
    if (!query || query.length > 1500) {
      return NextResponse.json({ error: "اكتب موضوعاً صالحاً للبحث (حتى 1,500 حرف)." }, { status: 400 });
    }
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "البحث العميق غير مهيأ حالياً. تحقق من GEMINI_API_KEY." }, { status: 503 });

    // Gemini 2.5 Flash is no longer available to new users; keep the model configurable.
    const model = process.env.WEB_SEARCH_MODEL || "gemini-3.5-flash-lite";
    const angles = [
      "خلفية الموضوع، المفاهيم الأساسية، والسياق التاريخي أو التقني",
      "أحدث التطورات والبيانات والأرقام والتواريخ المتاحة",
      "وجهات النظر المختلفة، الأدلة المؤيدة والمعارضة، والقيود أو المخاطر"
    ];
    const findings = await Promise.all(angles.map(angle => groundedSearch(apiKey, model, query, angle)));
    const sourceMap = new Map<string, WebSource>();
    for (const item of findings) for (const source of item.sources) {
      if (!sourceMap.has(source.url)) sourceMap.set(source.url, source);
    }
    const sources = Array.from(sourceMap.values()).slice(0, 15);
    const researchNotes = findings.map((item, index) => `محور البحث ${index + 1}:\\n${item.text}`).join("\\n\\n");
    const synthesisResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: `أنت محلل بحثي. اكتب تقريراً عربياً منظماً وعميقاً عن الموضوع التالي: "${query}". اعتمد حصراً على ملاحظات البحث المرفقة، ولا تضف حقائق غير مدعومة. وضّح ما هو مؤكد وما هو غير محسوم، واذكر التواريخ والأرقام كما وردت. استخدم العناوين التالية عند ملاءمتها: ملخص تنفيذي، الخلفية والسياق، النتائج الرئيسية، التطورات والبيانات، مقارنة وجهات النظر، المخاطر والقيود، الخلاصة. أشر إلى المصادر بأرقام [1] و[2] عند الاستفادة منها وفق قائمة المصادر التي ستُعرض منفصلة.\\n\\nملاحظات البحث:\\n${researchNotes.slice(0, 18000)}\\n\\nقائمة المصادر:\\n${sources.map((source, index) => `[${index + 1}] ${source.title} — ${source.url}`).join("\\n")}` }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 5000 }
        }),
        signal: AbortSignal.timeout(26000)
      }
    );
    const finalData = await synthesisResponse.json().catch(() => ({}));
    if (!synthesisResponse.ok) throw new Error(finalData?.error?.message || "Synthesis failed");
    const report = finalData?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => typeof part.text === "string" ? part.text : "").join("") || "";
    if (!report.trim()) throw new Error("No final report returned");
    return NextResponse.json({ report, sources, model, researchStages: 3 });
  } catch (error) {
    console.error("ONE AI deep research error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر إكمال البحث العميق الآن. حاول مجدداً بعد قليل." }, { status: 502 });
  }
}
