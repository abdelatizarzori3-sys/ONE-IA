import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { fetchExternal, isTorEnabled } from "@/lib/privacy/tor";
import { buildTavilyReport, prepareResearchSources, sanitizeFuturePublicationClaims, type ResearchFinding, type ResearchSource } from "@/lib/research/quality";

export const runtime = "nodejs";
export const maxDuration = 60;

function extractGemini(result: any): ResearchFinding {
  const candidate = result?.candidates?.[0];
  const text = candidate?.content?.parts?.map((part: { text?: string }) => typeof part.text === "string" ? part.text : "").join("") || "";
  const chunks = candidate?.groundingMetadata?.groundingChunks || [];
  const sources: ResearchSource[] = chunks.map((chunk: any) => ({
    title: typeof chunk?.web?.title === "string" ? chunk.web.title : "",
    url: typeof chunk?.web?.uri === "string" ? chunk.web.uri : ""
  })).filter((item: ResearchSource) => /^https?:\/\//i.test(item.url));
  return { text, sources };
}

async function groundedSearch(apiKey: string, model: string, query: string, angle: string, asOfDate: string): Promise<ResearchFinding> {
  const response = await fetchExternal(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tools: [{ google_search: {} }],
        contents: [{ role: "user", parts: [{ text: `أجرِ بحثاً موثقاً على الويب حول: ${query}. زاوية البحث: ${angle}. تاريخ اليوم المرجعي ${asOfDate}. لا تذكر أي صفحة أو بيانات على أنها منشورة قبل تاريخ اليوم إن كان تاريخها لاحقاً له. ميّز بوضوح بين الحقائق المنشورة والتوقعات المستقبلية، ولا تخترع أرقاماً أو تواريخ، واذكر عند غياب تاريخ النشر أنه غير متاح.` }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 2200 }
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

async function tavilySearch(apiKey: string, query: string, angle: string, asOfDate: string): Promise<ResearchFinding> {
  const response = await fetchExternal("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      query: `${query}. ${angle}. As of ${asOfDate}. فضّل المصادر الأصلية والجهات الموثوقة والمعلومات الحديثة والتواريخ الصريحة والأدلة. افصل الحقائق المنشورة عن التوقعات، ولا تعرض مادة بتاريخ مستقبلي على أنها منشورة بالفعل. إذا كان السؤال عن أدوات الذكاء الاصطناعي، فابحث عن أدوات ومنتجات محددة ومقارنات واستخدامات وأسعار وقيودها، واستبعد أخبار الأسهم والسلع والاقتصاد العام ما لم يطلبها السؤال.`,
      topic: "general",
      search_depth: "basic",
      max_results: 6,
      include_answer: false,
      include_raw_content: false,
      safe_search: true
    }),
    signal: AbortSignal.timeout(22000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data?.detail === "string" ? data.detail : typeof data?.message === "string" ? data.message : `Tavily request failed (${response.status})`;
    throw new Error(message);
  }
  const results = Array.isArray(data?.results) ? data.results : [];
  const sources: ResearchSource[] = results.map((item: any) => ({
    title: typeof item?.title === "string" ? item.title : "",
    url: typeof item?.url === "string" ? item.url : "",
    publishedDate: typeof item?.published_date === "string" ? item.published_date : null,
    score: typeof item?.score === "number" ? item.score : null,
    snippet: typeof item?.content === "string" ? item.content : typeof item?.raw_content === "string" ? item.raw_content : ""
  }));
  const snippets = results
    .filter((item: any) => !item?.published_date || !/^\d{4}-\d{2}-\d{2}/.test(item.published_date) || item.published_date.slice(0, 10) <= asOfDate)
    .map((item: any) => typeof item?.content === "string" ? item.content.trim() : "")
    .filter(Boolean)
    .slice(0, 6);
  const text = snippets.join("\n\n");
  if (!text.trim()) throw new Error("Tavily returned no usable research findings");
  return { text, sources };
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
    const now = new Date();
    const asOfDate = now.toISOString().slice(0, 10);
    const angles = [
      "الخلفية، المفاهيم الأساسية، والسياق التاريخي أو التقني",
      "أحدث التطورات والبيانات والأرقام والتواريخ المتاحة حتى تاريخ اليوم",
      "وجهات النظر المختلفة، الأدلة المؤيدة والمعارضة، والقيود أو المخاطر"
    ];

    let primaryError: unknown = null;
    if (geminiKey) {
      try {
        const findings = await Promise.all(angles.map(angle => groundedSearch(geminiKey, model, query, angle, asOfDate)));
        const sources = prepareResearchSources(findings, 18, now, query);
        const researchNotes = findings.map((item, index) => `محور البحث ${index + 1}:\n${sanitizeFuturePublicationClaims(item.text, asOfDate)}`).join("\n\n");
        const sourceNotes = sources.map((source, index) => `[${index + 1}] ${source.title} — ${source.url}`).join("\n");
        const synthesisResponse = await fetchExternal(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: `أنت محرر أبحاث صارم. تاريخ اليوم المرجعي هو ${asOfDate}. اكتب تقريراً عربياً منظماً وعميقاً عن: "${query}". اعتمد حصراً على ملاحظات البحث والمصادر المرفقة. لا تخترع حقائق أو أرقاماً أو تواريخ. لا تعرض أي تاريخ بعد ${asOfDate} على أنه تاريخ نشر أو حدث وقع بالفعل؛ يمكن ذكره فقط كتوقع مستقبلي مع وسم واضح. إذا ظهر تاريخ مستقبلي أو متناقض في مادة مصدر، فاذكر أن التاريخ يحتاج تحققاً ولا تستخدمه كحقيقة. اربط كل ادعاء مهم برقم مصدر [1]، وميّز بين الوقائع والاستنتاجات والتوقعات. لا تساوِ بين كثرة الصفحات واستقلال الأدلة. أضف ملخصاً تنفيذياً، المحاور الثلاثة، مقارنة الأدلة، المخاطر والقيود، وخلاصة.\n\nملاحظات البحث:\n${researchNotes.slice(0, 18000)}\n\nالمصادر:\n${sourceNotes}` }] }],
              generationConfig: { temperature: 0.1, maxOutputTokens: 5500 }
            }),
            signal: AbortSignal.timeout(26000)
          }
        );
        const finalData = await synthesisResponse.json().catch(() => ({}));
        if (!synthesisResponse.ok) throw new Error(finalData?.error?.message || `Gemini synthesis failed (${synthesisResponse.status})`);
        const rawReport = finalData?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => typeof part.text === "string" ? part.text : "").join("") || "";
        const report = sanitizeFuturePublicationClaims(rawReport, asOfDate);
        if (!report.trim()) throw new Error("Gemini returned no final report");
        return NextResponse.json({ report, sources, model, provider: "gemini", researchStages: 3, asOfDate, privacy: { tor: isTorEnabled() } });
      } catch (error) {
        primaryError = error;
        console.warn("ONE AI primary deep research provider failed; trying fallback.", error instanceof Error ? error.message : "unknown");
      }
    } else {
      primaryError = new Error("GEMINI_API_KEY is not configured");
    }

    if (tavilyKey) {
      try {
        const findings = await Promise.all(angles.map(angle => tavilySearch(tavilyKey, query, angle, asOfDate)));
        const sources = prepareResearchSources(findings, 18, now, query);
        const report = buildTavilyReport(query, angles, findings, sources, asOfDate);
        return NextResponse.json({
          report,
          sources,
          model: "tavily-search",
          provider: "tavily",
          researchStages: 3,
          fallback: true,
          asOfDate,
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
