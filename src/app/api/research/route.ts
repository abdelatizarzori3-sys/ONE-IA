import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { fetchExternal, isTorEnabled } from "@/lib/privacy/tor";

export const runtime = "nodejs";
export const maxDuration = 60;

type WebSource = { title: string; url: string };
type ResearchFinding = { text: string; sources: WebSource[] };

function extractGemini(result: any): ResearchFinding {
  const candidate = result?.candidates?.[0];
  const text = candidate?.content?.parts?.map((part: { text?: string }) => typeof part.text === "string" ? part.text : "").join("") || "";
  const chunks = candidate?.groundingMetadata?.groundingChunks || [];
  const sources: WebSource[] = chunks.map((chunk: any) => ({
    title: typeof chunk?.web?.title === "string" ? chunk.web.title : "",
    url: typeof chunk?.web?.uri === "string" ? chunk.web.uri : ""
  })).filter((item: WebSource) => /^https?:\/\//i.test(item.url));
  return { text, sources };
}

async function groundedSearch(apiKey: string, model: string, query: string, angle: string): Promise<ResearchFinding> {
  const response = await fetchExternal(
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
  if (!response.ok) throw new Error(data?.error?.message || `Gemini request failed (${response.status})`);
  const parsed = extractGemini(data);
  if (!parsed.text.trim()) throw new Error("Gemini returned no research findings");
  return parsed;
}

async function tavilySearch(apiKey: string, query: string, angle: string): Promise<ResearchFinding> {
  const response = await fetchExternal("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      query: `${query}. ${angle}. قدم خلاصة دقيقة باللغة العربية مع الحقائق والتواريخ، وميّز المؤكد من غير المحسوم.`,
      topic: "general",
      search_depth: "basic",
      max_results: 6,
      include_answer: "advanced",
      include_raw_content: false,
      safe_search: true
    }),
    signal: AbortSignal.timeout(18000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data?.detail === "string" ? data.detail : typeof data?.message === "string" ? data.message : `Tavily request failed (${response.status})`;
    throw new Error(message);
  }
  const sources: WebSource[] = (Array.isArray(data?.results) ? data.results : [])
    .map((item: any) => ({
      title: typeof item?.title === "string" ? item.title : "",
      url: typeof item?.url === "string" ? item.url : ""
    }))
    .filter((item: WebSource) => /^https?:\/\//i.test(item.url));
  const answer = typeof data?.answer === "string" ? data.answer.trim() : "";
  const snippets = (Array.isArray(data?.results) ? data.results : [])
    .map((item: any) => typeof item?.content === "string" ? item.content.trim() : "")
    .filter(Boolean)
    .slice(0, 6);
  const text = answer || snippets.join("\n\n");
  if (!text.trim()) throw new Error("Tavily returned no usable research findings");
  return { text, sources };
}

function uniqueSources(findings: ResearchFinding[], limit = 18): WebSource[] {
  const sourceMap = new Map<string, WebSource>();
  for (const finding of findings) {
    for (const source of finding.sources) {
      if (!sourceMap.has(source.url)) sourceMap.set(source.url, source);
    }
  }
  return Array.from(sourceMap.values()).slice(0, limit);
}

function buildTavilyReport(query: string, angles: string[], findings: ResearchFinding[], sources: WebSource[]) {
  const sections = findings.map((finding, index) => {
    const cited = finding.sources
      .map(source => sources.findIndex(item => item.url === source.url) + 1)
      .filter(index => index > 0);
    const references = Array.from(new Set(cited));
    return `## المحور ${index + 1}: ${angles[index]}\n\n${finding.text}\n\nالمصادر المرتبطة بهذا المحور: ${references.length ? references.map(number => `[${number}]`).join("، ") : "لم تُرجع الخدمة روابط مباشرة لهذا المحور."}`;
  });
  return [
    `# تقرير بحثي: ${query}`,
    "## ملخص تنفيذي",
    "أُعد هذا التقرير عبر مزود البحث الاحتياطي بعد تعذر إكمال البحث الأساسي. جُمعت النتائج من ثلاثة محاور مستقلة، وتُعرض روابط المصادر أسفل التقرير. راجع المصادر الأصلية قبل الاعتماد على الأرقام أو القرارات المهمة.",
    ...sections,
    "## ملاحظات منهجية",
    "هذا تقرير احتياطي مبني على نتائج البحث وملخصات Tavily، وليس Google Search grounding. قد تختلف التغطية وحداثة النتائج حسب المصادر المتاحة."
  ].join("\n\n");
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

    const geminiKey = process.env.GEMINI_API_KEY;
    const tavilyKey = process.env.TAVILY_API_KEY;
    const model = process.env.WEB_SEARCH_MODEL || "gemini-3.5-flash-lite";
    const angles = [
      "الخلفية، المفاهيم الأساسية، والسياق التاريخي أو التقني",
      "أحدث التطورات والبيانات والأرقام والتواريخ المتاحة",
      "وجهات النظر المختلفة، الأدلة المؤيدة والمعارضة، والقيود أو المخاطر"
    ];

    let primaryError: unknown = null;
    if (geminiKey) {
      try {
        const findings = await Promise.all(angles.map(angle => groundedSearch(geminiKey, model, query, angle)));
        const sources = uniqueSources(findings, 15);
        const researchNotes = findings.map((item, index) => `محور البحث ${index + 1}:\n${item.text}`).join("\n\n");
        const synthesisResponse = await fetchExternal(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: `أنت محلل بحثي. اكتب تقريراً عربياً منظماً وعميقاً عن الموضوع التالي: "${query}". اعتمد حصراً على ملاحظات البحث المرفقة، ولا تضف حقائق غير مدعومة. وضّح ما هو مؤكد وما هو غير محسوم، واذكر التواريخ والأرقام كما وردت. استخدم العناوين التالية عند ملاءمتها: ملخص تنفيذي، الخلفية والسياق، النتائج الرئيسية، التطورات والبيانات، مقارنة وجهات النظر، المخاطر والقيود، الخلاصة. أشر إلى المصادر بأرقام [1] و[2] عند الاستفادة منها وفق قائمة المصادر التي ستُعرض منفصلة.\n\nملاحظات البحث:\n${researchNotes.slice(0, 18000)}\n\nقائمة المصادر:\n${sources.map((source, index) => `[${index + 1}] ${source.title} — ${source.url}`).join("\n")}` }] }],
              generationConfig: { temperature: 0.2, maxOutputTokens: 5000 }
            }),
            signal: AbortSignal.timeout(26000)
          }
        );
        const finalData = await synthesisResponse.json().catch(() => ({}));
        if (!synthesisResponse.ok) throw new Error(finalData?.error?.message || `Gemini synthesis failed (${synthesisResponse.status})`);
        const report = finalData?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => typeof part.text === "string" ? part.text : "").join("") || "";
        if (!report.trim()) throw new Error("Gemini returned no final report");
        return NextResponse.json({ report, sources, model, provider: "gemini", researchStages: 3, privacy: { tor: isTorEnabled() } });
      } catch (error) {
        primaryError = error;
        console.warn("ONE AI primary deep research provider failed; trying fallback.", error instanceof Error ? error.message : "unknown");
      }
    } else {
      primaryError = new Error("GEMINI_API_KEY is not configured");
    }

    if (tavilyKey) {
      try {
        const findings = await Promise.all(angles.map(angle => tavilySearch(tavilyKey, query, angle)));
        const sources = uniqueSources(findings, 18);
        const report = buildTavilyReport(query, angles, findings, sources);
        return NextResponse.json({
          report,
          sources,
          model: "tavily-search",
          provider: "tavily",
          researchStages: 3,
          fallback: true,
          privacy: { tor: isTorEnabled() }
        });
      } catch (fallbackError) {
        console.error("ONE AI deep research fallback failed:", fallbackError instanceof Error ? fallbackError.message : "unknown");
      }
    }

    if (!geminiKey && !tavilyKey) {
      return NextResponse.json({ error: "البحث العميق غير مهيأ. أضف GEMINI_API_KEY أو TAVILY_API_KEY في إعدادات Vercel." }, { status: 503 });
    }
    console.error("ONE AI deep research providers unavailable:", primaryError instanceof Error ? primaryError.message : "unknown");
    return NextResponse.json({ error: "تعذر إكمال البحث العميق الآن. تحقق من حصة Gemini أو إعداد Tavily ثم حاول مجدداً." }, { status: 502 });
  } catch (error) {
    console.error("ONE AI deep research route error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "تعذر إكمال البحث العميق الآن. حاول مجدداً بعد قليل." }, { status: 502 });
  }
}
