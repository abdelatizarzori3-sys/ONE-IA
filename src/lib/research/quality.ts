export type ResearchSource = {
  title: string;
  url: string;
  publishedDate?: string | null;
  score?: number | null;
  snippet?: string;
  axes?: number[];
};

export type ResearchFinding = {
  text: string;
  sources: ResearchSource[];
};

function validHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

function parseDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (dateOnly) {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? null : parsed;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function normalizePublishedDate(value: unknown, now = new Date()): string | null {
  const parsed = parseDate(value);
  if (!parsed || parsed.getTime() > now.getTime()) return null;
  return parsed.toISOString().slice(0, 10);
}

export function isFuturePublishedDate(value: unknown, now = new Date()): boolean {
  const parsed = parseDate(value);
  return Boolean(parsed && parsed.getTime() > now.getTime());
}

export function sanitizeFuturePublicationClaims(text: string, asOfDate: string): string {
  const currentYear = Number(asOfDate.slice(0, 4));
  const publicationMarker = /published|publication|issued|release|report|تقرير|الصادر|المنشور|نُشر|نشر|صدر|صدرت|بتاريخ|إصدار/i;
  return text.split(/(?<=[.!?؟])\s+|\n+/).filter(sentence => {
    const years = sentence.match(/\b(?:19|20)\d{2}\b/g) || [];
    const containsFutureYear = years.some(year => Number(year) > currentYear);
    return !(containsFutureYear && publicationMarker.test(sentence));
  }).join("\n").trim();
}

function isToolResearchQuery(query: string): boolean {
  return /\b(tool|tools|software|platforms?|apps?|models?)\b|أدوات|برامج|تطبيقات|منصات|نماذج/i.test(query);
}

function isRelevantToolSource(source: ResearchSource): boolean {
  const text = `${source.title} ${source.snippet || ""}`;
  return /\b(ai tools?|tools?|software|platforms?|apps?|models?|assistant|chatgpt|gemini|claude|gpt|veo|kling|runway|capcut|canva|perplexity|copilot|cursor|midjourney|ideogram|elevenlabs|notebooklm)\b|أدوات|برامج|تطبيقات|منصات|نماذج|مساعد ذكي|مولد فيديو|تصميم بالذكاء الاصطناعي/i.test(text);
}

export function prepareResearchSources(findings: ResearchFinding[], limit = 18, now = new Date(), query = ""): ResearchSource[] {
  const byUrl = new Map<string, ResearchSource>();
  findings.forEach((finding, index) => {
    for (const source of finding.sources) {
      if (!validHttpUrl(source.url) || isFuturePublishedDate(source.publishedDate, now)) continue;
      if (isToolResearchQuery(query) && !isRelevantToolSource(source)) continue;
      const parsedUrl = new URL(source.url);
      parsedUrl.hash = "";
      const url = parsedUrl.toString();
      const existing = byUrl.get(url);
      const publishedDate = normalizePublishedDate(source.publishedDate, now);
      const score = typeof source.score === "number" && Number.isFinite(source.score) ? source.score : null;
      const snippet = typeof source.snippet === "string"
        ? sanitizeFuturePublicationClaims(source.snippet.trim(), now.toISOString().slice(0, 10)).slice(0, 900)
        : "";
      if (existing) {
        existing.axes = Array.from(new Set([...(existing.axes || []), index + 1]));
        if (!existing.publishedDate && publishedDate) existing.publishedDate = publishedDate;
        if ((existing.score === null || existing.score === undefined) && score !== null) existing.score = score;
        if (!existing.snippet && snippet) existing.snippet = snippet;
        if (!existing.title && source.title) existing.title = source.title;
        continue;
      }
      byUrl.set(url, {
        title: typeof source.title === "string" && source.title.trim() ? source.title.trim() : url,
        url,
        publishedDate,
        score,
        snippet,
        axes: [index + 1]
      });
    }
  });
  return Array.from(byUrl.values())
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
    .slice(0, Math.max(0, limit));
}

export function buildTavilyReport(
  query: string,
  angles: string[],
  findings: ResearchFinding[],
  sources: ResearchSource[],
  asOfDate: string
): string {
  const sections = findings.map((_finding, index) => {
    const evidence = sources
      .map((source, sourceIndex) => ({ source, number: sourceIndex + 1 }))
      .filter(({ source }) => (source.axes || []).includes(index + 1))
      .map(({ source, number }) => `- [${number}] **${source.title}**: ${source.snippet || "لم يتوفر مقتطف كافٍ؛ افتح المصدر الأصلي للتحقق."}`)
      .join("\\n");
    const references = sources
      .map((source, sourceIndex) => (source.axes || []).includes(index + 1) ? sourceIndex + 1 : 0)
      .filter(Boolean);
    return [
      `## المحور ${index + 1}: ${angles[index]}`,
      evidence || "لم يُعثر على مصدر صالح ومرتبط بهذا المحور. لا تُستنتج نتائج من إجابة عامة غير مسندة.",
      `المصادر الداعمة: ${references.length ? references.map(number => `[${number}]`).join("، ") : "لا توجد مصادر صالحة مرتبطة بهذا المحور."}`
    ].join("\\n\\n");
  });
  const comparison = angles.map((angle, index) => {
    const count = sources.filter(source => (source.axes || []).includes(index + 1)).length;
    return `- المحور ${index + 1} (${angle}): ${count} مصدر صالح.`;
  });
  const crossAxisSources = sources.filter(source => (source.axes || []).length > 1).length;
  return [
    `# تقرير بحثي: ${query}`,
    "## نطاق التحقق الزمني",
    `تاريخ إعداد التقرير: ${asOfDate}. لا تُعامل التواريخ اللاحقة لهذا اليوم كمنشورات متاحة؛ وقد استُبعدت المصادر التي تحمل تاريخ نشر مستقبلياً في بياناتها الوصفية. التوقعات المستقبلية تُعرض كتوقعات لا كحقائق.`,
    "## ملخص تنفيذي",
    "يعرض هذا التقرير مقتطفات مرتبطة بمصادر محددة لكل محور. لا تُعامل المقتطفات كتحقق مستقل؛ افتح الروابط الأصلية قبل اعتماد الأرقام أو المقارنات.",
    ...sections,
    "## مقارنة تغطية الأدلة",
    ...comparison,
    `عدد المصادر التي ظهرت في أكثر من محور: ${crossAxisSources}. تكرار المصدر نفسه عبر المحاور لا يُحسب دليلاً مستقلاً إضافياً.`,
    "## القيود المنهجية",
    "هذا مسار احتياطي يعتمد على مقتطفات نتائج Tavily ودرجات الصلة، وليس تحققاً بشرياً مستقلاً من كل صفحة. قد لا تتوفر تواريخ نشر لبعض الصفحات؛ وعند غياب التاريخ لا يمكن تأكيد حداثة المعلومة من بيانات البحث وحدها. لا تُعد كثرة النتائج أو درجة الصلة وحدهما دليلاً على صحة الادعاء."
  ].join("\\n\\n");
}
