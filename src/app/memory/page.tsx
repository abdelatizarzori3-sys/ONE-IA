"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Memory = { id: string; category: string; content: string; created_at: string; updated_at: string };
const labels: Record<string, string> = {
  general: "عام",
  preferences: "التفضيلات",
  projects: "المشاريع",
  work: "العمل والدراسة",
  goals: "الأهداف",
};

export default function MemoryPage() {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("general");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const response = await fetch("/api/memories", { credentials: "same-origin", cache: "no-store" });
    const data = await response.json();
    if (response.status === 401) { window.location.replace("/auth/sign-in"); return; }
    if (!response.ok) throw new Error(data.error || "تعذر تحميل الذاكرة.");
    setMemories(data.memories || []);
  }

  useEffect(() => {
    authClient.getSession().then(({ data, error: sessionError }) => {
      if (sessionError || !data?.user) { window.location.replace("/auth/sign-in"); return; }
      load().catch(e => setError(e instanceof Error ? e.message : "تعذر تحميل الذاكرة.")).finally(() => setLoading(false));
    }).catch(() => window.location.replace("/auth/sign-in"));
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = content.trim();
    if (!clean || saving) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/memories", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: clean, category }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر حفظ المعلومة.");
      setMemories(current => [data.memory, ...current]);
      setContent("");
      setNotice("تم حفظ المعلومة في ذاكرتك.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر حفظ المعلومة.");
    } finally { setSaving(false); }
  }

  async function edit(memory: Memory) {
    const next = window.prompt("عدّل المعلومة:", memory.content);
    if (next === null) return;
    const clean = next.trim();
    if (!clean || clean.length > 2000) { setError("المعلومة يجب أن تكون بين حرف واحد و2000 حرف."); return; }
    try {
      const response = await fetch("/api/memories", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: memory.id, content: clean, category: memory.category }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر تعديل المعلومة.");
      setMemories(current => current.map(item => item.id === memory.id ? data.memory : item));
      setNotice("تم تحديث المعلومة.");
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تعديل المعلومة."); }
  }

  async function remove(memory: Memory) {
    if (!window.confirm("هل تريد حذف هذه المعلومة من ذاكرتك؟")) return;
    try {
      const response = await fetch("/api/memories?id=" + encodeURIComponent(memory.id), { method: "DELETE", credentials: "same-origin" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر حذف المعلومة.");
      setMemories(current => current.filter(item => item.id !== memory.id));
      setNotice("تم حذف المعلومة.");
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حذف المعلومة."); }
  }

  return (
    <main dir="rtl" style={{ minHeight: "100vh", padding: "34px 18px", background: "#070b13", color: "#f4f7fb", fontFamily: "DM Sans, sans-serif" }}>
      <div style={{ width: "min(100%,850px)", margin: "0 auto" }}>
        <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 700 }}>✳ ONE AI</a>
        <header style={{ margin: "34px 0 24px" }}>
          <div style={{ color: "#70dce8", fontSize: 12, letterSpacing: 2 }}>ذاكرتك الشخصية</div>
          <h1 style={{ fontSize: 32, margin: "10px 0" }}>الذاكرة الذكية</h1>
          <p style={{ color: "#9aabc1", lineHeight: 1.9, maxWidth: 680 }}>أضف المعلومات التي تريد من ONE AI الاحتفاظ بها عن تفضيلاتك ومشاريعك وأهدافك. لا تُحفظ أي معلومة هنا إلا بإضافتك لها بنفسك.</p>
        </header>

        <section style={{ padding: 22, borderRadius: 18, background: "#0d1420", border: "1px solid rgba(160,190,230,.16)", marginBottom: 24 }}>
          <h2 style={{ fontSize: 18, margin: "0 0 16px" }}>إضافة معلومة بموافقتك</h2>
          <form onSubmit={save} style={{ display: "grid", gap: 12 }}>
            <select value={category} onChange={e => setCategory(e.target.value)} aria-label="تصنيف المعلومة" style={{ padding: 12, borderRadius: 10, color: "#f4f7fb", background: "#101d2d", border: "1px solid rgba(160,190,230,.2)" }}>
              {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <textarea value={content} onChange={e => setContent(e.target.value)} maxLength={2000} required rows={4} placeholder="مثال: أفضّل أن تكون الإجابات باللغة العربية ومباشرة..." style={{ resize: "vertical", padding: 14, borderRadius: 10, color: "#f4f7fb", background: "#101d2d", border: "1px solid rgba(160,190,230,.2)", font: "inherit", lineHeight: 1.7 }} />
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <small style={{ color: "#8294ad" }}>{content.length}/2000 حرف</small>
              <button type="submit" disabled={saving || !content.trim()} style={{ padding: "11px 20px", border: 0, borderRadius: 10, color: "#07121b", fontWeight: 700, background: "linear-gradient(120deg,#32cbd6,#8492ff)", cursor: "pointer", opacity: saving || !content.trim() ? .55 : 1 }}>{saving ? "جارٍ الحفظ..." : "احفظ في ذاكرتي"}</button>
            </div>
          </form>
        </section>

        <section style={{ padding: 22, borderRadius: 18, background: "#0d1420", border: "1px solid rgba(160,190,230,.16)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <h2 style={{ fontSize: 18, margin: 0 }}>المعلومات المحفوظة</h2>
            <span style={{ color: "#8294ad", fontSize: 12 }}>{memories.length} / 100</span>
          </div>
          {loading ? <p style={{ color: "#9aabc1" }}>جارٍ تحميل ذاكرتك...</p> : memories.length === 0 ? <p style={{ color: "#9aabc1", lineHeight: 1.8 }}>لا توجد معلومات محفوظة بعد. أضف أول معلومة تريد من ONE AI تذكرها.</p> : <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
            {memories.map(memory => <article key={memory.id} style={{ padding: 15, borderRadius: 12, background: "#101d2d", border: "1px solid rgba(160,190,230,.12)" }}>
              <div style={{ color: "#70dce8", fontSize: 11, marginBottom: 8 }}>{labels[memory.category] || labels.general}</div>
              <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.8, margin: "0 0 12px" }}>{memory.content}</p>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" onClick={() => void edit(memory)} style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid rgba(112,220,232,.35)", color: "#70dce8", background: "transparent", cursor: "pointer" }}>تعديل</button>
                <button type="button" onClick={() => void remove(memory)} style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid rgba(229,139,150,.35)", color: "#e58b96", background: "transparent", cursor: "pointer" }}>حذف</button>
              </div>
            </article>)}
          </div>}
        </section>

        {error && <p role="alert" style={{ color: "#ff9b9b", marginTop: 16 }}>{error}</p>}
        {notice && <p role="status" style={{ color: "#70dce8", marginTop: 16 }}>{notice}</p>}
        <p style={{ color: "#788aa2", fontSize: 12, lineHeight: 1.8, marginTop: 20 }}>التحكم بيدك: يمكنك تعديل أي معلومة أو حذفها. في هذه المرحلة نحفظ المعلومات ونديرها فقط؛ لن نغيّر محرك الردود أو نمرّر هذه البيانات إليه تلقائيًا.</p>
        <a href="/" style={{ display: "inline-block", marginTop: 12, color: "#70dce8", textDecoration: "none" }}>العودة إلى ONE AI ←</a>
      </div>
    </main>
  );
}
