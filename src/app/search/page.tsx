"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Source = { url: string; title: string };

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<Source[]>([]);
  const [provider, setProvider] = useState<"gemini" | "tavily" | "">("");
  const [torRouted, setTorRouted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    authClient.getSession().then(({ data, error: sessionError }) => {
      if (sessionError || !data?.user) window.location.replace("/auth/sign-in");
    }).catch(() => window.location.replace("/auth/sign-in"));
    const initial = new URLSearchParams(window.location.search).get("q");
    if (initial) {
      setQuery(initial);
      void runSearch(initial);
    }
  }, []);

  async function runSearch(value: string) {
    const clean = value.trim();
    if (!clean || busy) return;
    setBusy(true); setError(""); setAnswer(""); setSources([]); setProvider(""); setTorRouted(false);
    try {
      const response = await fetch("/api/search", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: clean })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر تنفيذ البحث.");
      setAnswer(data.answer || "");
      setSources(Array.isArray(data.sources) ? data.sources : []);
      setProvider(data.provider === "tavily" ? "tavily" : "gemini");
      setTorRouted(data.privacy?.tor === true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تنفيذ البحث.");
    } finally { setBusy(false); }
  }

  function exportResult() {
    const sourceList = sources.map((source, index) => `\n${index + 1}. [${source.title || source.url}](${source.url})`).join("");
    const content = `# نتائج البحث: ${query}\n\n${answer}\n\n## المصادر${sourceList || "\nلا توجد روابط مصادر مباشرة."}`;
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "one-ai-web-search.md"; link.click();
    URL.revokeObjectURL(url);
  }

  async function copyResult() {
    const sourceList = sources.map(source => `\n- ${source.title || source.url}: ${source.url}`).join("");
    await navigator.clipboard.writeText(`${answer}\n\nالمصادر:${sourceList}`);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams({ q: query.trim() });
    window.history.replaceState(null, "", `/search?${params.toString()}`);
    void runSearch(query);
  }

  return <main dir="auto" style={{ minHeight: "100vh", padding: "24px clamp(18px,5vw,64px)", background: "radial-gradient(ellipse at 75% 0%,rgba(24,95,145,.16),transparent 38%),#070b13", color: "#f4f7fb", fontFamily: "DM Sans, sans-serif" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, marginBottom: 46 }}>
      <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 700, letterSpacing: 1 }}>✳ ONE AI</a>
      <a href="/" style={{ color: "#aab9cc", textDecoration: "none", fontSize: 13 }}>← العودة إلى المحادثة</a>
    </header>
    <section style={{ maxWidth: 900, margin: "0 auto" }}>
      <p style={{ color: "#70dce8", letterSpacing: 2, fontSize: 11, fontWeight: 700 }}>LIVE WEB SEARCH</p>
      <h1 style={{ fontSize: "clamp(30px,5vw,44px)", margin: "10px 0" }}>البحث على الويب</h1>
      <p style={{ color: "#91a1b8", lineHeight: 1.7 }}>ابحث في الويب واعرض خلاصة مع روابط المصادر. هذه الصفحة منفصلة عن محرك المحادثة الأساسي.</p>
      <form onSubmit={submit} style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 26 }}>
        <input value={query} onChange={event => setQuery(event.target.value)} maxLength={2000} required placeholder="ما الموضوع الذي تريد البحث عنه؟" aria-label="موضوع البحث" style={{ flex: "1 1 280px", minWidth: 0, padding: "15px 16px", borderRadius: 12, border: "1px solid rgba(160,190,230,.2)", background: "#0d1420", color: "#f4f7fb", outline: "none" }}/>
        <button disabled={busy || !query.trim()} type="submit" style={{ padding: "14px 22px", border: 0, borderRadius: 11, color: "white", fontWeight: 700, cursor: "pointer", background: "linear-gradient(120deg,#32cbd6,#596eea)", opacity: busy || !query.trim() ? .6 : 1 }}>{busy ? "جارٍ البحث…" : "ابحث الآن"}</button>
      </form>
      {error && <p role="alert" style={{ color: "#ffaaaa", padding: 14, borderRadius: 10, background: "#351a24", marginTop: 20 }}>{error}</p>}
      {busy && <p role="status" style={{ color: "#91a1b8", marginTop: 24 }}>يجري البحث في الويب وتجميع المصادر…</p>}
      {answer && <article style={{ marginTop: 30, padding: "22px clamp(16px,3vw,28px)", border: "1px solid rgba(160,190,230,.15)", borderRadius: 18, background: "rgba(13,20,32,.92)" }}>
        <h2 style={{ marginTop: 0, fontSize: 20 }}>نتائج البحث</h2>
        <p style={{ color: "#91a1b8", fontSize: 12 }}>{provider === "tavily" ? "مصدر البحث: Tavily (احتياطي)" : "مصدر البحث: Gemini وGoogle Search"} · {sources.length} مصدر</p>
        {torRouted && <p style={{ color: "#70dce8", fontSize: 12 }}>تم تمرير اتصال مزوّد البحث عبر بوابة Tor المضبوطة على الخادم.</p> }
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "12px 0 20px" }}>
          <button type="button" onClick={() => void copyResult()} style={{ padding: "9px 13px", borderRadius: 9, border: "1px solid rgba(112,220,232,.35)", background: "#102231", color: "#70dce8", cursor: "pointer" }}>نسخ النتائج</button>
          <button type="button" onClick={exportResult} style={{ padding: "9px 13px", borderRadius: 9, border: "1px solid rgba(112,220,232,.35)", background: "#102231", color: "#70dce8", cursor: "pointer" }}>تنزيل التقرير Markdown</button>
        </div>
        <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.85, color: "#d9e4f1" }}>{answer}</div>
        {sources.length > 0 && <div style={{ borderTop: "1px solid rgba(160,190,230,.15)", marginTop: 24, paddingTop: 18 }}>
          <h3 style={{ fontSize: 14 }}>المصادر</h3>
          <ol style={{ paddingInlineStart: 22, display: "grid", gap: 10 }}>
            {sources.map((source, index) => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer" style={{ color: "#70dce8", lineHeight: 1.6 }}>{source.title || source.url}</a></li>)}
          </ol>
        </div>}
        {sources.length === 0 && <p style={{ color: "#91a1b8", fontSize: 12, marginTop: 18 }}>لم تُرفق الخدمة روابط مصادر مباشرة لهذه الإجابة؛ تحقق من المعلومات المهمة.</p>}
      </article>}
    </section>
  </main>;
}
