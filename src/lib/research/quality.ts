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
  if (!parsed) return null;
  if (parsed.getTime() > now.getTime()) return null;
  return parsed.toISOString().slice(0, 10);
}

export function sanitizeFuturePublicationClaims(text: string, asOfDate: string): string {\n  const currentYear = Number(asOfDate.slice(0, 4));\n  const publicationMarker = /published|publication|issued|release|report|تقرير|الصادر|المنشور|نُشر|نشر|صدر|صدرت|بتاريخ|إصدار/i;\n  return text.split(/(?<=[.!?؟])\\s+|\\n+/).filter(sentence => {\n    const years = sentence.match(/\\b(?:19|20)\\d{2}\\b/g) || [];\n    const containsFutureYear = years.some(year => Number(year) > currentYear);\n    return !(containsFutureYear && publicationMarker.test(sentence));\n  }).join("\\n").trim();\n}\n\nexport function isFuturePublishedDate(value: unknown, now = new Date()): boolean {
  const parsed = parseDate(value);
  return Boolean(parsed && parsed.getTime() > now.getTime());
}

export function prepareResearchSources(findings: ResearchFinding[], limit = 18, now = new Date()): ResearchSource[] {
  const byUrl = new Map<string, ResearchSource>();
  findings.forEach((finding, index) => {
    for (const source of finding.sources) {
      if (!validHttpUrl(source.url) || isFuturePublishedDate(source.publishedDate, now)) continue;
      const parsedUrl = new URL(source.url);
      parsedUrl.hash = "";
      const url = parsedUrl.toString();
      const existing = byUrl.get(url);
      const publishedDate = normalizePublishedDate(source.publishedDate, now);
      const score = typeof source.score === "number" && Number.isFinite(source.score) ? source.score : null;
      const snippet = typeof source.snippet === "string" ? sanitizeFuturePublicationClaims(source.snippet.trim(), now.toISOString().slice(0, 10)).slice(0, 900) : "";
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
  const sections = findings.map((finding, index) => {
    const references = sources
      .map((source, sourceIndex) => (source.axes || []).includes(index + 1) ? sourceIndex + 1 : 0)
      .filter(Boolean);
    const text = sanitizeFuturePublicationClaims(finding.text, asOfDate) || "لم تُرجع خدمة البحث خلاصة قابلة للاستخدام لهذا المحور بعد استبعاد ادعاءات النشر المستقبلية.";
    return [
      `## المحور ${index + 1}: ${angles[index]}`,
      text,
      `المصادر الداعمة: ${references.length ? references.map(number => `[${number}]`).join("، ") : "لا توجد مصادر صالحة مرتبطة بهذا المحور."}`
    ].join("\n\n");
  });
  return [
    `# تقرير بحثي: ${query}`,
    `## نطاق التحقق الزمني`,
    `تاريخ إعداد التقرير: ${asOfDate}. لا تُعامل التواريخ اللاحقة لهذا اليوم كمنشورات متاحة؛ وقد استُبعدت المصادر التي تحمل تاريخ نشر مستقبلياً في بياناتها الوصفية. التوقعات المستقبلية تُعرض كتوقعات لا كحقائق.`,
    "## ملخص تنفيذي",
    "يعرض هذا التقرير نتائج ثلاثة استعلامات بحث مستقلة. أُبقيت الادعاءات مرتبطة بالمحور ومصادره، ويجب الرجوع إلى المصدر الأصلي عند وجود رقم أو معلومة مؤثرة.",
    ...sections,
    "## مقارنة وتقييم الأدلة",
    "قارن بين المحاور الثلاثة من حيث اتفاق المصادر واختلافها. لا يُعد تكرار الادعاء في صفحات متعددة دليلاً مستقلاً إذا كانت تنقل عن المصدر نفسه. لم تُضف أرقام أو تواريخ غير موجودة في محتوى النتائج.",
    "## القيود المنهجية",
    "هذا مسار احتياطي يعتمد على نتائج Tavily ومقتطفات المصادر المتاحة، وليس تحققاً بشرياً مستقلاً من كل صفحة. قد لا تتوفر تواريخ نشر لبعض الصفحات؛ وعند غياب التاريخ لا يمكن تأكيد حداثة المعلومة من بيانات البحث وحدها."
  ].join("\n\n");
}
