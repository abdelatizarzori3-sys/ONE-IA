"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Repository = { id: number; name: string; fullName: string; private: boolean; url: string; defaultBranch: string; updatedAt: string };

const panel: React.CSSProperties = { border: "1px solid rgba(160,190,230,.16)", borderRadius: 16, background: "rgba(13,20,32,.92)", padding: 20 };
const field: React.CSSProperties = { width: "100%", padding: "12px 14px", borderRadius: 10, border: "1px solid rgba(160,190,230,.22)", background: "#080f1b", color: "#f4f7fb", outline: "none", boxSizing: "border-box" };
const button: React.CSSProperties = { padding: "11px 16px", border: 0, borderRadius: 10, color: "#07121d", fontWeight: 800, background: "linear-gradient(120deg,#70dce8,#8aa5ff)", cursor: "pointer" };

export default function ExecutionPage() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [repository, setRepository] = useState("");
  const [branch, setBranch] = useState("one-ai-work");
  const [base, setBase] = useState("main");
  const [path, setPath] = useState("docs/one-ai-note.md");
  const [content, setContent] = useState("# ONE AI\n\nCreated through the ONE AI GitHub workspace.\n");
  const [prTitle, setPrTitle] = useState("ONE AI changes");
  const [prDescription, setPrDescription] = useState("Changes prepared through ONE AI. Please review before merging.");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    authClient.getSession().then(({ data, error }) => {
      if (error || !data?.user) { window.location.replace("/auth/sign-in"); return; }
      void loadRepositories();
    }).catch(() => window.location.replace("/auth/sign-in"));
  }, []);

  async function loadRepositories() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/integrations/github/repositories", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر قراءة مستودعات GitHub.");
      const list = Array.isArray(data.repositories) ? data.repositories as Repository[] : [];
      setRepositories(list); setConnected(true);
      if (list.length) { setRepository(list[0].fullName); setBase(list[0].defaultBranch || "main"); }
    } catch (cause) {
      setConnected(false);
      setError(cause instanceof Error ? cause.message : "موصل GitHub غير مهيأ.");
    } finally { setLoading(false); }
  }

  async function runAction(action: string, payload: Record<string, string>) {
    if (!repository) { setError("اختر مستودعاً أولاً."); return; }
    setLoading(true); setError(""); setStatus("");
    try {
      const response = await fetch("/api/integrations/github/actions", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, repository, ...payload })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "فشلت العملية.");
      if (action === "create_pull_request" && data.url) setStatus("تم إنشاء طلب الدمج: " + data.url);
      else if (action === "commit_file") setStatus("تم حفظ الملف في الفرع " + data.branch + " — " + data.path);
      else setStatus("تم إنشاء الفرع: " + data.branch);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر إكمال العملية.");
    } finally { setLoading(false); }
  }

  const selected = repositories.find(item => item.fullName === repository);
  return <main dir="rtl" style={{ minHeight: "100vh", padding: "26px clamp(16px,5vw,64px)", background: "radial-gradient(ellipse at 78% 0%,rgba(24,95,145,.18),transparent 38%),#070b13", color: "#f4f7fb", fontFamily: "DM Sans, sans-serif" }}>
    <header style={{ maxWidth: 1100, margin: "0 auto 38px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
      <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 800 }}>✳ ONE AI</a>
      <a href="/" style={{ color: "#aab9cc", textDecoration: "none", fontSize: 13 }}>العودة إلى المحادثة ←</a>
    </header>
    <section style={{ maxWidth: 1100, margin: "0 auto" }}>
      <p style={{ color: "#70dce8", letterSpacing: 2, fontSize: 11, fontWeight: 800 }}>ONE AI · WEB & EXECUTION WORKSPACE</p>
      <h1 style={{ fontSize: "clamp(30px,5vw,46px)", margin: "8px 0" }}>مركز الويب والتنفيذ</h1>
      <p style={{ color: "#9aabc0", lineHeight: 1.9, maxWidth: 820 }}>مساحة موحّدة للبحث المباشر، البحث العميق متعدد المراحل، والعمل على مستودعات GitHub المصرّح بها. لا يتم دمج التغييرات تلقائياً في الفرع الرئيسي.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,230px),1fr))", gap: 14, margin: "26px 0" }}>
        <a href="/search" style={{ ...panel, textDecoration: "none", color: "inherit" }}><b style={{ color: "#70dce8" }}>⌕ البحث على الويب</b><p style={{ color: "#9aabc0", lineHeight: 1.7, fontSize: 13 }}>بحث حي مع خلاصة وروابط المصادر المتاحة.</p><span style={{ color: "#70dce8", fontSize: 13 }}>فتح محرك البحث ←</span></a>
        <a href="/research" style={{ ...panel, textDecoration: "none", color: "inherit" }}><b style={{ color: "#70dce8" }}>✧ البحث العميق</b><p style={{ color: "#9aabc0", lineHeight: 1.7, fontSize: 13 }}>ثلاثة محاور بحث متوازية ثم تقرير موحد بالمراجع.</p><span style={{ color: "#70dce8", fontSize: 13 }}>بدء دراسة عميقة ←</span></a>
        <a href="/integrations" style={{ ...panel, textDecoration: "none", color: "inherit" }}><b style={{ color: "#70dce8" }}>⇄ الاتصالات</b><p style={{ color: "#9aabc0", lineHeight: 1.7, fontSize: 13 }}>إدارة الخدمات الخارجية وصلاحيات الربط.</p><span style={{ color: "#70dce8", fontSize: 13 }}>إدارة الاتصالات ←</span></a>
        <a href="/github-agent" style={{ ...panel, textDecoration: "none", color: "inherit", borderColor: "rgba(112,220,232,.45)" }}><b style={{ color: "#70dce8" }}>✧ فوّض ONE AI عبر GitHub</b><p style={{ color: "#9aabc0", lineHeight: 1.7, fontSize: 13 }}>دع الوكيل يفحص المستودع ويقترح الإصلاحات ويحفظها في فرع مستقل ويفتح Pull Request بعد موافقتك.</p><span style={{ color: "#70dce8", fontSize: 13 }}>بدء التفويض الذكي ←</span></a>
      </div>

      <section style={panel}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <div><h2 style={{ margin: 0, fontSize: 21 }}>إدارة GitHub</h2><p style={{ color: "#9aabc0", fontSize: 13, lineHeight: 1.7 }}>استعراض المستودعات، إنشاء فرع، حفظ ملف، وفتح Pull Request.</p></div>
          <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}><a href="/github-agent" style={{ ...button, textDecoration: "none", display: "inline-flex", alignItems: "center" }}>✧ فوّض المهمة إلى ONE AI</a><button type="button" onClick={() => void loadRepositories()} disabled={loading} style={button}>{loading ? "جارٍ التنفيذ…" : "تحديث المستودعات"}</button></div>
        </div>
        {error && <p role="alert" style={{ color: "#ffaaaa", background: "#351a24", padding: 12, borderRadius: 9 }}>{error}</p>}
        {status && <p role="status" style={{ color: "#9de8c5", background: "rgba(35,120,85,.14)", padding: 12, borderRadius: 9, overflowWrap: "anywhere" }}>{status}</p>}
        {!connected && !loading && <p style={{ color: "#e7c47a", fontSize: 13 }}>يلزم تفعيل موصل GitHub في Vercel Connect ومنحه صلاحيات Contents وPull requests للمستودعات المطلوبة.</p>}
        {connected && repositories.length === 0 && <p style={{ color: "#9aabc0" }}>لا توجد مستودعات متاحة للتطبيق. تحقق من اختيار المستودعات في تثبيت GitHub App.</p>}
        {repositories.length > 0 && <>
          <label style={{ display: "block", margin: "16px 0 7px", color: "#b9c8d9", fontSize: 13 }}>المستودع</label>
          <select value={repository} onChange={event => { setRepository(event.target.value); const item = repositories.find(repo => repo.fullName === event.target.value); if (item) setBase(item.defaultBranch || "main"); }} style={field}>
            {repositories.map(repo => <option key={repo.id} value={repo.fullName}>{repo.fullName}{repo.private ? " · خاص" : " · عام"}</option>)}
          </select>
          {selected && <p style={{ color: "#8497ae", fontSize: 12 }}>الفرع الافتراضي: {selected.defaultBranch} · <a href={selected.url} target="_blank" rel="noreferrer" style={{ color: "#70dce8" }}>فتح GitHub</a></p>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,250px),1fr))", gap: 16, marginTop: 20 }}>
            <div style={{ borderTop: "1px solid rgba(160,190,230,.14)", paddingTop: 16 }}>
              <h3 style={{ fontSize: 16 }}>١. إنشاء فرع عمل</h3>
              <label style={{ display: "block", marginBottom: 7, fontSize: 12, color: "#9aabc0" }}>اسم الفرع الجديد</label>
              <input value={branch} onChange={event => setBranch(event.target.value)} style={field}/>
              <label style={{ display: "block", margin: "12px 0 7px", fontSize: 12, color: "#9aabc0" }}>ينطلق من</label>
              <input value={base} onChange={event => setBase(event.target.value)} style={field}/>
              <button type="button" disabled={loading || !branch.trim()} onClick={() => { if (window.confirm("هل تريد إنشاء هذا الفرع في مستودع GitHub المحدد؟")) void runAction("create_branch", { branch, base }); }} style={{ ...button, marginTop: 12 }}>إنشاء الفرع</button>
            </div>
            <div style={{ borderTop: "1px solid rgba(160,190,230,.14)", paddingTop: 16 }}>
              <h3 style={{ fontSize: 16 }}>٢. حفظ ملف في الفرع</h3>
              <label style={{ display: "block", marginBottom: 7, fontSize: 12, color: "#9aabc0" }}>مسار الملف</label>
              <input value={path} onChange={event => setPath(event.target.value)} style={field}/>
              <label style={{ display: "block", margin: "12px 0 7px", fontSize: 12, color: "#9aabc0" }}>محتوى الملف</label>
              <textarea value={content} onChange={event => setContent(event.target.value)} rows={7} style={{ ...field, resize: "vertical", fontFamily: "monospace" }}/>
              <button type="button" disabled={loading || !branch.trim() || !path.trim() || !content.trim()} onClick={() => { if (window.confirm("سيُحفظ الملف على فرع العمل. هل توافق؟")) void runAction("commit_file", { branch, path, content }); }} style={{ ...button, marginTop: 12 }}>حفظ الملف على GitHub</button>
            </div>
            <div style={{ borderTop: "1px solid rgba(160,190,230,.14)", paddingTop: 16 }}>
              <h3 style={{ fontSize: 16 }}>٣. فتح طلب دمج</h3>
              <label style={{ display: "block", marginBottom: 7, fontSize: 12, color: "#9aabc0" }}>عنوان الطلب</label>
              <input value={prTitle} onChange={event => setPrTitle(event.target.value)} style={field}/>
              <label style={{ display: "block", margin: "12px 0 7px", fontSize: 12, color: "#9aabc0" }}>وصف التغييرات</label>
              <textarea value={prDescription} onChange={event => setPrDescription(event.target.value)} rows={4} style={{ ...field, resize: "vertical" }}/>
              <p style={{ color: "#8497ae", fontSize: 12 }}>من: {branch} · إلى: {base}</p>
              <button type="button" disabled={loading || !branch.trim() || !base.trim() || !prTitle.trim()} onClick={() => { if (window.confirm("هل تريد فتح Pull Request؟ لن يتم الدمج تلقائياً.")) void runAction("create_pull_request", { head: branch, base, title: prTitle, description: prDescription }); }} style={button}>فتح Pull Request</button>
            </div>
          </div>
        </>}
      </section>
      <section style={{ ...panel, marginTop: 18 }}>
        <h2 style={{ fontSize: 17, marginTop: 0 }}>ما المقصود بالويب العميق هنا؟</h2>
        <p style={{ color: "#aebed0", fontSize: 13, lineHeight: 1.9, marginBottom: 0 }}>البحث العميق يجمع نتائج متعددة ويقارنها. ويمكن توسيع نطاق البحث لاحقاً إلى قواعد بيانات وأرشيفات ومصادر تتطلب حساباً بعد ربطها بصلاحياتك. لا يتجاوز ONE AI تسجيل الدخول أو الجدران المدفوعة أو ضوابط الوصول، ولا يوفّر وصولاً إلى أنظمة خاصة دون تفويض. خدمة البحث الحالية تحتاج إلى GEMINI_API_KEY في بيئة Vercel؛ إذا لم يكن مضبوطاً ستظهر رسالة إعداد واضحة.</p>
      </section>
    </section>
  </main>;
}
