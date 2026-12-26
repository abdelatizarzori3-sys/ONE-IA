"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Repository = { id: number; fullName: string; private: boolean; url: string; defaultBranch: string };
type Patch = { path: string; content: string; summary?: string };
type Proposal = { summary: string; files: Patch[]; tests: string[]; risks: string[] };
const panel: React.CSSProperties = { border: "1px solid rgba(160,190,230,.16)", borderRadius: 16, background: "rgba(13,20,32,.92)", padding: 20 };
const field: React.CSSProperties = { width: "100%", padding: "12px 14px", borderRadius: 10, border: "1px solid rgba(160,190,230,.22)", background: "#080f1b", color: "#f4f7fb", boxSizing: "border-box" };
const button: React.CSSProperties = { padding: "11px 16px", border: 0, borderRadius: 10, color: "#07121d", fontWeight: 800, background: "linear-gradient(120deg,#70dce8,#8aa5ff)", cursor: "pointer" };

function parseProposal(value: string): Proposal {
  const cleaned = value.trim().replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`$/, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("لم يُرجع النموذج خطة تغييرات بصيغة قابلة للقراءة. أعد التحليل بصياغة أوضح.");
  const parsed = JSON.parse(cleaned.slice(start, end + 1));
  if (!Array.isArray(parsed.files) || parsed.files.length < 1 || parsed.files.length > 5) throw new Error("الخطة لا تحتوي من 1 إلى 5 ملفات قابلة للتطبيق.");
  const files = parsed.files.map((item: any) => {
    if (typeof item.path !== "string" || typeof item.content !== "string" || !item.path || item.path.startsWith("/") || item.path.split("/").some((part: string) => !part || part === "." || part === "..") || item.path.length > 220 || item.content.length > 120000) throw new Error("أحد تغييرات الملفات غير صالح أو يتجاوز الحد.");
    return { path: item.path, content: item.content, summary: typeof item.summary === "string" ? item.summary : "" };
  });
  return { summary: String(parsed.summary || "تعديلات مقترحة"), files, tests: Array.isArray(parsed.tests) ? parsed.tests.map(String) : [], risks: Array.isArray(parsed.risks) ? parsed.risks.map(String) : [] };
}

export default function GitHubAgentPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [repo, setRepo] = useState("");
  const [base, setBase] = useState("");
  const [task, setTask] = useState("");
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [branch, setBranch] = useState("");
  const [prUrl, setPrUrl] = useState("");

  useEffect(() => {
    authClient.getSession().then(({ data, error: authError }) => {
      if (authError || !data?.user) { window.location.replace("/auth/sign-in"); return; }
      void loadRepos();
    }).catch(() => window.location.replace("/auth/sign-in"));
  }, []);

  async function loadRepos() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/integrations/github/repositories", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر تحميل مستودعات GitHub.");
      const list = Array.isArray(data.repositories) ? data.repositories as Repository[] : [];
      setRepos(list);
      if (list.length) { setRepo(list[0].fullName); setBase(list[0].defaultBranch || "main"); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر الاتصال بـ GitHub."); }
    finally { setLoading(false); }
  }

  async function analyze() {
    if (!repo || !task.trim()) { setError("اختر المستودع واكتب المهمة المطلوبة."); return; }
    setLoading(true); setError(""); setStatus("يفحص ONE AI بنية المستودع والملفات النصية المتاحة…"); setProposal(null); setPrUrl("");
    try {
      const inspectionResponse = await fetch("/api/integrations/github/inspect", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository: repo, ref: base })
      });
      const inspection = await inspectionResponse.json();
      if (!inspectionResponse.ok) throw new Error(inspection.error || "فشل فحص المستودع.");
      const context = (inspection.files || []).map((file: { path: string; content: string }) => "\n\n--- FILE: " + file.path + " ---\n" + file.content).join("");
      const prompt = [
        "أنت وكيل هندسة برمجيات يعمل داخل ONE AI. نفّذ تحليل المهمة على المستودع المرفق، واقترح تعديلات دقيقة فقط. لا تدّع أنك شغّلت اختبارات أو نفّذت تغييرات.",
        "أعد JSON صالحاً فقط دون Markdown وبالشكل: { \"summary\": string, \"files\": [{ \"path\": string, \"content\": string, \"summary\": string }], \"tests\": [string], \"risks\": [string] }.",
        "أعد المحتوى الكامل لكل ملف تريد تغييره، بحد أقصى 5 ملفات. لا تقترح حذف ملفات أو تعديل الأسرار أو ملفات المصادقة أو قاعدة البيانات أو src/app/api/chat/route.ts. إذا لم تتوفر معلومات كافية فلا تخترع؛ أعد files فارغة ووضح ذلك في summary.",
        "المستودع: " + repo + "، الفرع الأساسي: " + base,
        "مهمة المستخدم: " + task,
        "ملحوظة الفحص: " + inspection.note + " وعدد الملفات المقروءة: " + inspection.fileCount + ".",
        "محتوى الملفات:" + context
      ].join("\n\n");
      const chatResponse = await fetch("/api/chat", {
        method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: prompt }] })
      });
      const chat = await chatResponse.json();
      if (!chatResponse.ok) throw new Error(chat.error || "تعذر الحصول على خطة من ONE AI.");
      setConversationId(chat.conversationId || null);
      const parsed = parseProposal(chat.answer || "");
      setProposal(parsed);
      setStatus("اكتمل التحليل. راجع الملفات المقترحة قبل تفويض الكتابة إلى GitHub.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر تحليل المهمة."); setStatus(""); }
    finally { setLoading(false); }
  }

  async function githubAction(action: string, payload: Record<string, string>) {
    const response = await fetch("/api/integrations/github/actions", {
      method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, repository: repo, ...payload })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "فشلت عملية GitHub.");
    return data;
  }

  async function applyAndOpenPR() {
    if (!proposal || !repo || !base) return;
    if (!window.confirm("سيُنشأ فرع مستقل وتُحفظ الملفات المقترحة ثم يُفتح Pull Request للمراجعة. لن يتم الدمج. هل توافق؟")) return;
    setApplying(true); setError(""); setStatus("إنشاء فرع مستقل…");
    const safeName = "one-ai/delegated-" + new Date().toISOString().slice(0, 10) + "-" + Math.random().toString(36).slice(2, 7);
    try {
      await githubAction("create_branch", { branch: safeName, base });
      setBranch(safeName);
      for (let index = 0; index < proposal.files.length; index++) {
        const file = proposal.files[index];
        setStatus("حفظ الملف " + (index + 1) + " من " + proposal.files.length + ": " + file.path);
        await githubAction("commit_file", { branch: safeName, path: file.path, content: file.content });
      }
      setStatus("فتح Pull Request…");
      const pr = await githubAction("create_pull_request", {
        head: safeName, base,
        title: "ONE AI: " + (task.slice(0, 150) || "delegated repository changes"),
        description: "## ملخص\n" + proposal.summary + "\n\n## الملفات\n" + proposal.files.map(file => "- " + file.path + (file.summary ? ": " + file.summary : "")).join("\n") + "\n\n## الاختبارات المقترحة\n" + proposal.tests.map(item => "- " + item).join("\n") + "\n\n## ملاحظات ومخاطر\n" + proposal.risks.map(item => "- " + item).join("\n") + "\n\nأُنشئ هذا الطلب بواسطة ONE AI. لم يتم الدمج تلقائياً؛ يرجى مراجعة التغييرات ونتائج CI."
      });
      setPrUrl(pr.url || "");
      setStatus("تم حفظ التغييرات وفتح Pull Request. انتظر فحوصات GitHub Actions وراجع الفرق قبل الدمج.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر إكمال التفويض."); }
    finally { setApplying(false); }
  }

  const selected = repos.find(item => item.fullName === repo);
  return <main dir="rtl" style={{ minHeight: "100vh", padding: "26px clamp(16px,5vw,64px)", background: "radial-gradient(ellipse at 78% 0%,rgba(24,95,145,.18),transparent 38%),#070b13", color: "#f4f7fb", fontFamily: "DM Sans, sans-serif" }}>
    <header style={{ maxWidth: 1050, margin: "0 auto 30px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
      <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 800 }}>✳ ONE AI</a>
      <a href="/execution" style={{ color: "#aab9cc", textDecoration: "none", fontSize: 13 }}>العودة إلى مركز GitHub ←</a>
    </header>
    <section style={{ maxWidth: 1050, margin: "0 auto" }}>
      <p style={{ color: "#70dce8", letterSpacing: 2, fontSize: 11, fontWeight: 800 }}>ONE AI · DELEGATED ENGINEERING</p>
      <h1 style={{ fontSize: "clamp(30px,5vw,46px)", margin: "8px 0" }}>فوّض مهمة GitHub إلى ONE AI</h1>
      <p style={{ color: "#9aabc0", lineHeight: 1.9, maxWidth: 850 }}>اختر المستودع واكتب النتيجة المطلوبة. سيفحص ONE AI عينة من ملفات المستودع، ويقترح تعديلات كاملة، ثم ينتظر موافقتك قبل إنشاء فرع وحفظ التغييرات وفتح Pull Request. لا دمج تلقائياً.</p>
      <section style={{ ...panel, display: "grid", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0, fontSize: 19 }}>مهمة الوكيل</h2>
          <button type="button" onClick={() => void loadRepos()} disabled={loading || applying} style={button}>تحديث المستودعات</button>
        </div>
        <label style={{ display: "grid", gap: 7, color: "#aebed0", fontSize: 13 }}>مستودع GitHub
          <select value={repo} onChange={event => { const next = repos.find(item => item.fullName === event.target.value); setRepo(event.target.value); setBase(next?.defaultBranch || "main"); setProposal(null); }} style={field}>
            {repos.map(item => <option key={item.id} value={item.fullName}>{item.fullName}{item.private ? " · خاص" : " · عام"}</option>)}
          </select>
        </label>
        {selected && <p style={{ margin: 0, color: "#8297ad", fontSize: 12 }}>الفرع الافتراضي: {selected.defaultBranch} · <a href={selected.url} target="_blank" rel="noreferrer" style={{ color: "#70dce8" }}>فتح المستودع</a></p>}
        <label style={{ display: "grid", gap: 7, color: "#aebed0", fontSize: 13 }}>الفرع الذي سيُفحص
          <input value={base} onChange={event => setBase(event.target.value)} style={field} placeholder="main"/>
        </label>
        <label style={{ display: "grid", gap: 7, color: "#aebed0", fontSize: 13 }}>ما المهمة التي تريد من ONE AI تنفيذها؟
          <textarea value={task} onChange={event => { setTask(event.target.value); setProposal(null); }} rows={5} maxLength={2000} style={{ ...field, resize: "vertical" }} placeholder="مثال: افحص تسجيل الدخول وأصلح مشكلة Invalid origin دون تغيير المصادقة أو حذف الوظائف…"/>
        </label>
        <button type="button" disabled={loading || applying || !repo || !task.trim()} onClick={() => void analyze()} style={{ ...button, justifySelf: "start", opacity: loading || applying || !repo || !task.trim() ? .6 : 1 }}>{loading ? "جارٍ الفحص والتحليل…" : "افحص المهمة وضع خطة تنفيذ"}</button>
        {status && <p role="status" style={{ color: "#9de8c5", background: "rgba(35,120,85,.14)", padding: 12, borderRadius: 9, lineHeight: 1.8 }}>{status}</p>}
        {error && <p role="alert" style={{ color: "#ffaaaa", background: "#351a24", padding: 12, borderRadius: 9 }}>{error}</p>}
      </section>
      {proposal && <section style={{ ...panel, marginTop: 18, display: "grid", gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 20 }}>خطة التغييرات للمراجعة</h2>
        <p style={{ color: "#c2d0df", lineHeight: 1.8, margin: 0 }}>{proposal.summary}</p>
        <div><b>الملفات المقترحة ({proposal.files.length})</b>
          {proposal.files.map(file => <article key={file.path} style={{ border: "1px solid rgba(160,190,230,.14)", borderRadius: 10, padding: 12, marginTop: 9 }}>
            <b style={{ color: "#70dce8", direction: "ltr", display: "block", textAlign: "left" }}>{file.path}</b>
            {file.summary && <p style={{ color: "#9aabc0", fontSize: 12 }}>{file.summary}</p>}
            <details><summary style={{ cursor: "pointer", color: "#b8c8d8", fontSize: 13 }}>معاينة المحتوى الكامل</summary><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 360, overflow: "auto", background: "#070b13", padding: 12, borderRadius: 8, fontSize: 11, direction: "ltr" }}>{file.content}</pre></details>
          </article>)}
        </div>
        <div><b>الاختبارات المقترحة</b><ul style={{ color: "#aebed0", lineHeight: 1.8 }}>{proposal.tests.map((item, index) => <li key={index}>{item}</li>)}</ul></div>
        {proposal.risks.length > 0 && <div><b>المخاطر أو النواقص</b><ul style={{ color: "#e7c47a", lineHeight: 1.8 }}>{proposal.risks.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
        <p style={{ color: "#e7c47a", fontSize: 12, lineHeight: 1.8 }}>الفحص الحالي يقرأ عينة محدودة من الملفات النصية. لا يشغّل بيئة المشروع بنفسه. سيُطلب من GitHub Actions تشغيل الفحوصات عند إنشاء Pull Request إذا كانت إعدادات CI موجودة.</p>
        <button type="button" disabled={applying} onClick={() => void applyAndOpenPR()} style={{ ...button, justifySelf: "start", opacity: applying ? .6 : 1 }}>{applying ? "جارٍ تنفيذ التفويض…" : "أوافق: احفظ التغييرات وافتح Pull Request"}</button>
        {branch && <p style={{ color: "#9aabc0", fontSize: 12 }}>فرع العمل: {branch}</p>}
        {prUrl && <a href={prUrl} target="_blank" rel="noreferrer" style={{ color: "#70dce8", overflowWrap: "anywhere" }}>فتح Pull Request للمراجعة ←</a>}
      </section>}
      <section style={{ ...panel, marginTop: 18 }}>
        <h2 style={{ marginTop: 0, fontSize: 17 }}>حدود الأمان</h2>
        <p style={{ color: "#aebed0", fontSize: 13, lineHeight: 1.9, marginBottom: 0 }}>لا يكتب ONE AI في الفرع الأساسي، ولا يحذف الملفات، ولا يغيّر أسرار المستودع أو المصادقة أو قاعدة البيانات أو محرك المحادثة. لا يدمج Pull Request ولا ينشر تلقائياً. راجع كل ملف ونتائج CI قبل الدمج.</p>
      </section>
    </section>
  </main>;
}
