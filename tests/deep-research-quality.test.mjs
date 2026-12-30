import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTavilyReport,
  isFuturePublishedDate,
  normalizePublishedDate,
  prepareResearchSources,
  sanitizeFuturePublicationClaims
} from "../src/lib/research/quality.ts";

const now = new Date("2026-12-26T12:00:00.000Z");

test("rejects future publication dates instead of treating them as current sources", () => {
  assert.equal(isFuturePublishedDate("2027-12-02", now), true);
  assert.equal(normalizePublishedDate("2027-12-02", now), null);
  assert.equal(normalizePublishedDate("2026-12-20", now), "2026-12-20");
});

test("deduplicates sources, removes unsafe URLs, and keeps source metadata", () => {
  const findings = [
    { text: "A", sources: [
      { title: "Primary source", url: "https://example.com/report#top", publishedDate: "2026-12-20", score: 0.9, snippet: "Evidence A" },
      { title: "Future source", url: "https://future.example/report", publishedDate: "2027-01-01" },
      { title: "Unsafe", url: "javascript:alert(1)" }
    ] },
    { text: "B", sources: [
      { title: "Duplicate", url: "https://example.com/report", score: 0.8, snippet: "Evidence B" }
    ] }
  ];
  const sources = prepareResearchSources(findings, 18, now);
  assert.equal(sources.length, 1);
  assert.equal(sources[0].url, "https://example.com/report");
  assert.deepEqual(sources[0].axes, [1, 2]);
  assert.equal(sources[0].publishedDate, "2026-12-20");
  assert.equal(sources[0].snippet, "Evidence A");
});

test("fallback report labels its as-of date and compares source coverage by axis", () => {
  const findings = [
    { text: "Background evidence.", sources: [{ title: "A", url: "https://a.example" }] },
    { text: "Recent evidence.", sources: [{ title: "B", url: "https://b.example" }] },
    { text: "Risk evidence.", sources: [{ title: "C", url: "https://c.example" }] }
  ];
  const sources = prepareResearchSources(findings, 18, now);
  const report = buildTavilyReport("Test topic", ["Background", "Updates", "Risks"], findings, sources, "2026-12-26");
  assert.match(report, /2026-12-26/);
  assert.match(report, /المحور 1/);
  assert.match(report, /المحور 2/);
  assert.match(report, /المحور 3/);
  assert.match(report, /أكثر من محور/);
});

test("removes claims that describe future-dated material as already published", () => {
  const text = "Metricool issued its report on 2 December 2027 with 95% usage. Forecasts for 2027 remain projections.";
  const cleaned = sanitizeFuturePublicationClaims(text, "2026-12-26");
  assert.doesNotMatch(cleaned, /issued its report on 2 December 2027/i);
  assert.match(cleaned, /Forecasts for 2027 remain projections/);
});


test("filters unrelated market coverage from AI tool research", () => {
  const findings = [{ text: "Mixed results", sources: [
    { title: "أفضل أدوات الذكاء الاصطناعي للفيديو", url: "https://tools.example/ai-video", snippet: "مقارنة أدوات الفيديو" },
    { title: "توقع سعر سهم IBM لعام 2027", url: "https://markets.example/ibm", snippet: "إيرادات وأسهم وذكاء اصطناعي" },
    { title: "توقعات أسعار النحاس", url: "https://markets.example/copper", snippet: "السلع وأسواق المعادن" }
  ] }];
  const sources = prepareResearchSources(findings, 18, now, "ما أقوى أدوات الذكاء الاصطناعي لعام 2027");
  assert.deepEqual(sources.map(source => source.url), ["https://tools.example/ai-video"]);
});

test("fallback report cites source snippets instead of relying on an uncited generated answer", () => {
  const findings = [{ text: "Uncited broad claim.", sources: [
    { title: "Specific AI tool", url: "https://tool.example", snippet: "The tool supports video generation." }
  ] }, { text: "", sources: [] }, { text: "", sources: [] }];
  const sources = prepareResearchSources(findings, 18, now);
  const report = buildTavilyReport("AI tools", ["Background", "Updates", "Risks"], findings, sources, "2026-12-26");
  assert.match(report, /Specific AI tool/);
  assert.match(report, /video generation/);
  assert.doesNotMatch(report, /Uncited broad claim/);
  assert.match(report, /لا توجد مصادر صالحة مرتبطة بهذا المحور/);
});

test("formats fallback report with real line breaks, not literal escape sequences", () => {
  const findings = [{ text: "", sources: [{ title: "A", url: "https://a.example", snippet: "Evidence A" }] }];
  const sources = prepareResearchSources(findings, 18, now);
  const report = buildTavilyReport("Test topic", ["Background"], findings, sources, "2026-12-26");
  assert.match(report, /\n/);
  assert.doesNotMatch(report, /\\n/);
});
