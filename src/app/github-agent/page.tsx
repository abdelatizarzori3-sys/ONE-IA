"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Repository = { id: number; fullName: string; private: boolean; url: string; defaultBranch: string };
type ProposedFile = { path: string; content: string; summary?: string };
type Proposal = { repository: string; base: string; task: string; summary: string; files: ProposedFile[]; tests: string[]; risks: string[] };
type Message = { role: "user" | "assistant"; content: string };

const panel: React.CSSProperties = { border: "1px solid rgba(160,190,230,.16)", borderRadius: 16, background: "rgba(13,20,32,.92)", padding: 18 };

function parseProposal(value: string): Omit<Proposal, "repository" | "base" | "task"> {
  const cleaned = value.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("لم أستطع إعداد خطة ملفات قابلة للتطبيق. أعد صياغة المهمة أو أضف تفاصيل.");
  const parsed = JSON.parse(cleaned.slice(start, end + 1));
  if (!Array.isArray(parsed.files) || parsed.files.length < 1 || parsed.files.length > 5) throw new Error("لم تتضمن الخطة من ملف إلى خمسة ملفات قابلة للتعديل.");
  const files = parsed.files.map((item: any) => {
    if (typeof item.path !== "string" || typeof item.content !== "string" || !item.path || item.path.startsWith("/") || item.path.split("/").some((part: string) => !part || part === "." || part === "..") || item.path.length > 220 || item.content.length > 120000) throw new Error("أحد مسارات الملفات أو محتوياتها غير صالح.");
    return { path: item.path, content: item.content, summary: typeof item.summary === "string" ? item.summary : "" };
  });
  return { summary: String(parsed.summary || "خطة تغييرات"), files, tests: Array.isArray(parsed.tests) ? parsed.tests.map(String) : [], risks: Array.isArray(parsed.risks) ? parsed.risks.map(String) : [] };
}

export default function GitHubAgentPage() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", content: "مرحباً! أنا وكيل ONE AI المتخصص في GitHub وهندسة البرمجيات. اكتب المهمة كما تشرحها لمهندس يعمل معك. إذا كان لديك أكثر من مستودع، اذكر اسم المستودع في رسالتك. سأفحصه وأعرض خطة، ولن أكتب أي تغيير قبل موافقتك الصريحة." }]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [selectedRepo, setSelectedRepo] = useState<Repository | null>(null);
  const [status, setStatus] = useState("");
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy, status]);

  useEffect(() => {
    authClient.getSession().then(({ data, error: authError }) => {
      if (authError || !data?.user) { window.location.replace("/auth/sign-in"); return; }
      void fetch("/api/integrations/github/repositories", { credentials: "same-origin", cache: "no-store" })
        .then(async response => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "تعذر الاتصال بموصل GitHub.");
          const list = Array.isArray(data.repositories) ? data.repositories as Repository[] : [];
          setRepositories(list);
          if (!list.length) setError("لا توجد مستودعات متاحة. تحقق من ربط GitHub واختيار المستودعات المسموح بها.");
        }).catch(cause => setError(cause instanceof Error ? cause.message : "تعذر تحميل مستودعات GitHub."));
    }).catch(() => window.location.replace("/auth/sign-in"));
  }, []);

  async function githubAction(action: string, repository: string, payload: Record<string, string>) {
    const response = await fetch("/api/integrations/github/actions", {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, repository, ...payload })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "فشلت عملية GitHub.");
    return data;
  }

  async function applyProposal(current: Proposal) {
    const branch = "one-ai/delegated-" + new Date().toISOString().slice(0, 10) + "-" + Math.random().toString(36).slice(2, 7);
    setStatus("أنشئ فرع عمل معزولاً…");
    await githubAction("create_branch", current.repository, { branch, base: current.base });
    for (let index = 0; index < current.files.length; index++) {
      const file = current.files[index];
      setStatus("حفظ الملف " + (index + 1) + " من " + current.files.length + ": " + file.path);
      await githubAction("commit_file", current.repository, { branch, path: file.path, content: file.content });
    }
    setStatus("فتح Pull Request للمراجعة…");
    const pr = await githubAction("create_pull_request", current.repository, {
      head: branch,
      base: current.base,
      title: "ONE AI: " + current.task.slice(0, 150),
      description: "## ملخص\n" + current.summary + "\n\n## الملفات\n" + current.files.map(file => "- " + file.path + (file.summary ? ": " + file.summary : "")).join("\n") + "\n\n## الاختبارات المقترحة\n" + current.tests.map(item => "- " + item).join("\n") + "\n\n## المخاطر\n" + current.risks.map(item => "- " + item).join("\n") + "\n\nلم يتم الدمج تلقائياً. يرجى مراجعة التغييرات ونتائج CI."
    });
    setStatus("");
    setProposal(null);
    setMessages(currentMessages => [...currentMessages, { role: "assistant", content: "تم إنشاء فرع مستقل وحفظ التغييرات وفتح Pull Request. لم يتم الدمج.\n\n" + (pr.url || "تم فتح الطلب على GitHub.") }]);
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const value = draft.trim();
    if (!value || busy) return;
    setDraft("");
    setError("");
    setBusy(true);
    setMessages(current => [...current, { role: "user", content: value }]);
    try {
      if (proposal && /^(نعم|أوافق|وافق|نفّذ|نفذ|اعتمد|yes|approve|go ahead)[.!\s]*$/i.test(value)) {
        setStatus("جارٍ تنفيذ التفويض بعد موافقتك…");
        await applyProposal(proposal);
        return;
      }
      if (proposal && /^(إلغاء|الغاء|توقف|لا|cancel|stop)[.!\s]*$/i.test(value)) {
        setProposal(null);
        setStatus("");
        setMessages(current => [...current, { role: "assistant", content: "ألغيت خطة الكتابة. لم أغيّر أي شيء في GitHub." }]);
        return;
      }

      const repoMention = repositories.find(item => value.toLowerCase().includes(item.fullName.toLowerCase()) || value.toLowerCase().includes(item.fullName.split("/")[1].toLowerCase()));
      const chosen = repoMention || (repositories.length === 1 ? repositories[0] : null);
      if (!chosen) {
        setMessages(current => [...current, { role: "assistant", content: repositories.length ? "لدي أكثر من مستودع متاح. اكتب اسم المستودع كما يظهر في GitHub داخل رسالتك، وسأتابع دون الحاجة إلى قوائم أو حقول إضافية." : "لا يوجد مستودع GitHub متاح حالياً. تحقق من الربط والصلاحيات أولاً." }]);
        return;
      }
      setSelectedRepo(chosen);
      setStatus("يفحص ONE AI المستودع " + chosen.fullName + "…");
      const inspectResponse = await fetch("/api/integrations/github/inspect", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository: chosen.fullName, ref: chosen.defaultBranch || "main" })
      });
      const inspection = await inspectResponse.json();
      if (!inspectResponse.ok) throw new Error(inspection.error || "تعذر فحص المستودع.");
      const context = (inspection.files || []).map((file: { path: string; content: string }) => "\n\n--- FILE: " + file.path + " ---\n" + file.content).join("");
      const prompt = [
        "أنت وكيل هندسة برمجيات مفوّض. حلل طلب المستخدم اعتماداً على عينة الملفات المرفقة. لا تدّع تشغيل اختبارات أو تنفيذ تغييرات.",
        "أعد JSON صالحاً فقط بالشكل { \"summary\": string, \"files\": [{ \"path\": string, \"content\": string, \"summary\": string }], \"tests\": [string], \"risks\": [string] }.",
        "أعد المحتوى الكامل للملفات التي يلزم تعديلها، بحد أقصى 5 ملفات. لا تحذف ملفات ولا تعدل الأسرار أو المصادقة أو قاعدة البيانات أو ملفات CI أو محرك المحادثة src/app/api/chat/route.ts. إذا كانت العينة غير كافية فلا تخترع تغييرات.",
        "المستودع: " + chosen.fullName + "، الفرع: " + chosen.defaultBranch,
        "المهمة: " + value,
        "ملاحظة الفحص: " + inspection.note + " الملفات المقروءة: " + inspection.fileCount,
        "محتوى الملفات:" + context
      ].join("\n\n");
      const chatResponse = await fetch("/api/chat", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: prompt }] })
      });
      const chat = await chatResponse.json();
      if (!chatResponse.ok) throw new Error(chat.error || "تعذر الحصول على تحليل من ONE AI.");
      const parsed = parseProposal(chat.answer || "");
      const nextProposal: Proposal = { ...parsed, repository: chosen.fullName, base: chosen.defaultBranch || "main", task: value };
      setProposal(nextProposal);
      setMessages(current => [...current, { role: "assistant", content: "اكتمل الفحص الأولي للمستودع " + chosen.fullName + ".\n\n" + parsed.summary + "\n\nالملفات المقترحة: " + parsed.files.map(file => file.path).join("، ") + "\n\nالاختبارات المقترحة: " + (parsed.tests.join("؛ ") || "لم تُحدد بعد") + "\n\nملاحظة: قرأت عينة محدودة من الملفات، ولم أشغّل الاختبارات بنفسي. هل توافق على إنشاء فرع مستقل وحفظ هذه التغييرات وفتح Pull Request؟ اكتب «أوافق» للتنفيذ أو «إلغاء» للتراجع." }]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر إكمال المهمة.");
    } finally {
      setBusy(false);
      setStatus("");
    }
  }

  return <main dir="rtl" style={{ minHeight: "100vh", padding: "20px clamp(14px,4vw,44px)", background: "radial-gradient(ellipse at 78% 0%,rgba(24,95,145,.18),transparent 38%),#070b13", color: "#f4f7fb", fontFamily: "DM Sans, sans-serif", display: "flex", flexDirection: "column" }}>
    <header style={{ maxWidth: 900, width: "100%", margin: "0 auto 22px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 800 }}>✳ ONE AI</a>
      <a href="/execution" style={{ color: "#aab9cc", textDecoration: "none", fontSize: 13 }}>العودة إلى مساحة التنفيذ ←</a>
    </header>
    <section style={{ maxWidth: 900, width: "100%", margin: "0 auto", flex: 1, display: "flex", flexDirection: "column" }}>
      <div style={{ marginBottom: 16 }}>
        <p style={{ color: "#70dce8", letterSpacing: 2, fontSize: 11, fontWeight: 800 }}>ONE AI · GITHUB DELEGATE</p>
        <h1 style={{ fontSize: "clamp(26px,4vw,38px)", margin: "6px 0" }}>محادثة وكيل GitHub</h1>
        <p style={{ color: "#9aabc0", lineHeight: 1.8, fontSize: 13 }}>اطلب ما تريد بلغة طبيعية. لا توجد قوائم إدارة أو حقول فرعية؛ يطلب الوكيل موافقتك قبل أي كتابة.</p>
      </div>
      <section style={{ ...panel, flex: 1, minHeight: 360, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ color: "#8da2b9", fontSize: 12 }}>{repositories.length ? "موصل GitHub متاح · " + repositories.length + " مستودع" : "جارٍ التحقق من اتصال GitHub…"}</div>
        {selectedRepo && <div style={{ color: "#70dce8", fontSize: 12 }}>المستودع الحالي: {selectedRepo.fullName}</div>}
        <div style={{ display: "grid", gap: 14 }}>
          {messages.map((message, index) => <article key={index} style={{ display: "flex", gap: 10, alignItems: "flex-start", justifyContent: message.role === "user" ? "flex-start" : "flex-end" }}>
            <div style={{ maxWidth: "88%", borderRadius: 14, padding: "12px 14px", background: message.role === "user" ? "rgba(65,112,160,.22)" : "rgba(112,220,232,.08)", border: "1px solid rgba(160,190,230,.13)", lineHeight: 1.9, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              <div style={{ color: message.role === "user" ? "#9bb9da" : "#70dce8", fontSize: 11, fontWeight: 800, marginBottom: 5 }}>{message.role === "user" ? "أنت" : "ONE AI · GitHub"}</div>
              {message.content}
            </div>
          </article>)}
        </div>
        {status && <p role="status" style={{ color: "#9de8c5", fontSize: 12 }}>{status}</p>}
        {error && <p role="alert" style={{ color: "#ffaaaa", background: "#351a24", padding: 12, borderRadius: 9, fontSize: 13 }}>{error}</p>}
        <div ref={bottom}/>
        <form onSubmit={send} style={{ display: "flex", gap: 9, alignItems: "end", marginTop: "auto", paddingTop: 14, borderTop: "1px solid rgba(160,190,230,.13)" }}>
          <textarea value={draft} onChange={event => setDraft(event.target.value)} rows={2} maxLength={3000} placeholder="اكتب مهمة GitHub هنا…" disabled={busy} style={{ flex: 1, resize: "vertical", minHeight: 52, maxHeight: 150, padding: 13, borderRadius: 12, border: "1px solid rgba(160,190,230,.22)", background: "#080f1b", color: "#f4f7fb", font: "inherit", boxSizing: "border-box" }}/>
          <button type="submit" disabled={busy || !draft.trim()} style={{ padding: "13px 17px", border: 0, borderRadius: 12, background: "linear-gradient(120deg,#70dce8,#8aa5ff)", color: "#07121d", fontWeight: 800, opacity: busy || !draft.trim() ? .55 : 1 }}>{busy ? "…" : "إرسال"}</button>
        </form>
      </section>
      <p style={{ color: "#8093aa", fontSize: 11, lineHeight: 1.8, marginTop: 12 }}>يُنشأ فرع مستقل وتُمنع المسارات الحساسة على الخادم. لا حذف، لا تعديل للفرع الأساسي، ولا دمج تلقائي. الفحوصات الفعلية تعتمد على GitHub Actions.</p>
    </section>
  </main>;
}
