"use client";

import { CSSProperties, Dispatch, SetStateAction, useEffect, useState } from "react";

type Repository = { id: number; fullName: string; private: boolean; url: string; defaultBranch: string };
type Message = { role: "user" | "assistant"; content: string };
type ProposedFile = { path: string; content: string; summary?: string };
type Proposal = { repository: string; base: string; task: string; summary: string; files: ProposedFile[]; tests: string[]; risks: string[] };

const panel: CSSProperties = { border: "1px solid rgba(112,220,232,.25)", borderRadius: 16, background: "rgba(8,16,28,.98)", padding: 16, marginBottom: 12, color: "#f4f7fb" };
const isAuthorizationRequest = (value: string) => /authorize|authorization|connect.{0,12}github|تفويض|فوّض|فوض|اربط|ربط/i.test(value);
const isChangeRequest = (value: string) => /\b(fix|change|modify|update|edit|implement|add|remove|refactor|repair|build|create|debug|publish|push|commit|deploy|write|generate|test|run)\b|أصلح|اصلح|تصحيح|صحح|عدّل|عدل|غيّر|غير|أضف|اضف|احذف|نفّذ|نفذ|انشر|النشر|نشر|ارفع|رفع|احفظ|حفظ|برمج|طوّر|طور|أنشئ|انشئ|ابن|بناء|اكتب|اختبر|شغّل|شغل/i.test(value);
const isInspectionRequest = (value: string) => /\b(inspect|review|audit|analy[sz]e|scan|check|explain this code|status|list|show)\b|افحص|فحص|راجع|مراجعة|حلّل|حلل|دقق|تدقيق|اشرح الكود|تحقق|اعرض|أظهر|اظهر|حالة|استعرض/i.test(value);

function parseProposal(value: string): { summary: string; files: ProposedFile[]; tests: string[]; risks: string[] } {
  const cleaned = value.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("لم أستطع إعداد اقتراح تغييرات صالح. لم يتم تعديل GitHub.");
  const parsed = JSON.parse(cleaned.slice(start, end + 1));
  if (!Array.isArray(parsed.files) || parsed.files.length > 5) throw new Error("يجب ألا يتجاوز الاقتراح خمسة ملفات. لم يتم تعديل GitHub.");
  const files = parsed.files.map((file: any) => {
    if (typeof file.path !== "string" || typeof file.content !== "string" || !file.path || file.path.startsWith("/") || file.path.split("/").some((part: string) => !part || part === "." || part === "..") || file.content.length > 120000) throw new Error("اقتراح الملف غير صالح. لم يتم تعديل GitHub.");
    return { path: file.path, content: file.content, summary: typeof file.summary === "string" ? file.summary : "" };
  });
  return { summary: String(parsed.summary || "اقتراح تغييرات"), files, tests: Array.isArray(parsed.tests) ? parsed.tests.map(String) : [], risks: Array.isArray(parsed.risks) ? parsed.risks.map(String) : [] };
}

export default function GitHubAssistant({ ar, onClose, messages, setMessages, conversationId, setConversationId, pendingRequest, onRequestHandled, onBusyChange }: { ar: boolean; onClose: () => void; messages: Message[]; setMessages: Dispatch<SetStateAction<Message[]>>; conversationId: string | null; setConversationId: Dispatch<SetStateAction<string | null>>; pendingRequest: string; onRequestHandled: () => void; onBusyChange: (busy: boolean) => void }) {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<Repository | null>(null);
  const [authorizationUrl, setAuthorizationUrl] = useState("");
  const [connectionMessage, setConnectionMessage] = useState("");
  const [loadingRepos, setLoadingRepos] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);

  useEffect(() => { void loadRepositories(); }, []);
  useEffect(() => {
    if (loadingRepos || authorizationUrl || repositories.length === 0) return;
    try {
      const raw = window.sessionStorage.getItem("one-ai:github-pending");
      if (!raw) return;
      const pending = JSON.parse(raw) as { text?: string; at?: number };
      if (typeof pending.text !== "string" || !pending.text.trim() || typeof pending.at !== "number" || Date.now() - pending.at > 15 * 60 * 1000) {
        window.sessionStorage.removeItem("one-ai:github-pending");
        return;
      }
      window.sessionStorage.removeItem("one-ai:github-pending");
      void send(pending.text);
    } catch {
      // The user can resend the request if session storage is unavailable.
    }
  }, [loadingRepos, authorizationUrl, repositories.length]);
  useEffect(() => {
    if (!pendingRequest.trim()) return;
    onBusyChange(true);
    if (loadingRepos) return;
    void send(pendingRequest).finally(onRequestHandled);
  }, [pendingRequest, loadingRepos, onBusyChange, onRequestHandled]);

  async function loadRepositories(): Promise<{ repositories: Repository[]; authorizationUrl: string }> {
    setLoadingRepos(true); setConnectionMessage(""); setError("");
    try {
      const response = await fetch("/api/integrations/github/repositories", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (response.status === 409 && data.authorizationRequired && typeof data.authorizationUrl === "string") {
        setRepositories([]); setSelectedRepo(null); setAuthorizationUrl(data.authorizationUrl);
        setConnectionMessage(ar ? "اربط حساب GitHub عندما تحتاج إلى فحص مستودع أو تعديل ملف. يمكنك مواصلة النقاش هنا دون ربط." : "Connect GitHub when you need repository inspection or file changes. You can keep chatting here meanwhile.");
        return { repositories: [], authorizationUrl: data.authorizationUrl };
      }
      if (!response.ok) throw new Error(data.error || "تعذر تحميل مستودعات GitHub.");
      setAuthorizationUrl("");
      const list = Array.isArray(data.repositories) ? data.repositories as Repository[] : [];
      setRepositories(list);
      setSelectedRepo(current => current && list.some(item => item.id === current.id) ? list.find(item => item.id === current.id)! : list.length === 1 ? list[0] : null);
      if (!list.length) setConnectionMessage(ar ? "لا توجد مستودعات متاحة لهذا التفويض بعد. يمكنك متابعة النقاش أو منح التطبيق وصولاً إلى مستودع من GitHub." : "No repositories are available to this authorization yet. You can keep chatting or grant the GitHub app access to a repository.");
      return { repositories: list, authorizationUrl: "" };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "تعذر تحميل مستودعات GitHub.";
      setConnectionMessage(message);
      return { repositories: [], authorizationUrl: "" };
    } finally { setLoadingRepos(false); }
  }

  async function askModel(nextMessages: Message[], prompt: string) {
    const response = await fetch("/api/chat", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [...nextMessages, { role: "user", content: prompt }].slice(-16), conversationId }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "تعذر الحصول على رد من ONE AI.");
    if (typeof data.answer !== "string" || !data.answer.trim()) throw new Error("لم يصل رد صالح من ONE AI.");
    setConversationId(data.conversationId || conversationId);
    return data.answer as string;
  }

  async function githubAction(action: string, repository: string, payload: Record<string, string>) {
    const response = await fetch("/api/integrations/github/actions", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, repository, ...payload }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "فشلت عملية GitHub.");
    return data;
  }

  async function applyProposal(current: Proposal) {
    const branch = "one-ai/delegated-" + new Date().toISOString().slice(0, 10) + "-" + Math.random().toString(36).slice(2, 7);
    setStatus(ar ? "تثبيت موافقتك على الملفات المحددة…" : "Securing your approval for the exact proposed files…");
    const approval = await githubAction("approve_proposal", current.repository, {
      branch, base: current.base,
      files: JSON.stringify(current.files.map(file => ({ path: file.path, content: file.content }))),
    });
    if (typeof approval.approvalToken !== "string" || !approval.approvalToken) throw new Error(ar ? "تعذر تثبيت الموافقة الآمنة. لم يتم تعديل GitHub." : "Could not secure the approval token. GitHub was not changed.");
    const approvalToken = approval.approvalToken as string;
    setStatus(ar ? "إنشاء فرع عمل مستقل…" : "Creating an isolated work branch…");
    await githubAction("create_branch", current.repository, { branch, base: current.base, approvalToken });
    for (let i = 0; i < current.files.length; i++) {
      setStatus((ar ? "حفظ الملف " : "Saving file ") + (i + 1) + "/" + current.files.length + ": " + current.files[i].path);
      await githubAction("commit_file", current.repository, { branch, path: current.files[i].path, content: current.files[i].content, approvalToken });
    }
    setStatus(ar ? "فتح طلب مراجعة…" : "Opening a pull request…");
    const pr = await githubAction("create_pull_request", current.repository, { head: branch, base: current.base, approvalToken, title: "ONE AI: " + current.task.slice(0, 150), description: "## Summary\n" + current.summary + "\n\n## Files\n" + current.files.map(file => "- " + file.path + (file.summary ? ": " + file.summary : "")).join("\n") + "\n\n## Suggested tests\n" + current.tests.map(item => "- " + item).join("\n") + "\n\n## Risks\n" + current.risks.map(item => "- " + item).join("\n") + "\n\nNot merged automatically." });
    setProposal(null);
    setMessages(currentMessages => [...currentMessages, { role: "assistant", content: (ar ? "تم إنشاء فرع مستقل وفتح Pull Request للمراجعة. لم يتم الدمج.\n" : "Created an isolated branch and opened a pull request for review. It was not merged.\n") + (pr.url || "") }]);
  }

  async function send(request: string) {
    const value = request.trim();
    if (!value || busy) return;
    setError(""); setBusy(true); onBusyChange(true);
    const next = [...messages, { role: "user" as const, content: value }];
    setMessages(next);
    try {
      if (proposal && /^(نعم|أوافق|وافق|نفّذ|نفذ|اعتمد|yes|approve|go ahead)[.!\s]*$/i.test(value)) {
        await applyProposal(proposal); return;
      }
      if (proposal && /^(إلغاء|الغاء|توقف|لا|cancel|stop)[.!\s]*$/i.test(value)) {
        setProposal(null);
        setMessages(current => [...current, { role: "assistant", content: ar ? "ألغيت الاقتراح. لم أغيّر أي شيء في GitHub." : "Proposal cancelled. Nothing was changed in GitHub." }]); return;
      }

      const wantsAuthorization = isAuthorizationRequest(value);
      const wantsChange = isChangeRequest(value);
      const wantsInspect = isInspectionRequest(value);
      let availableRepositories = repositories;
      let currentAuthorizationUrl = authorizationUrl;
      if (!availableRepositories.length && !currentAuthorizationUrl) {
        const refreshed = await loadRepositories();
        availableRepositories = refreshed.repositories;
        currentAuthorizationUrl = refreshed.authorizationUrl;
      }
      if (wantsAuthorization) {
        if (currentAuthorizationUrl) {
          setMessages(current => [...current, { role: "assistant", content: ar
            ? "طلبتَ تفويض GitHub. استخدم رابط «تفويض حساب GitHub» الظاهر أعلى هذه المحادثة، ثم وافق على الصلاحيات في صفحة GitHub الرسمية. سأتابع بعد عودتك إلى ONE AI."
            : "GitHub authorization is ready. Open the “Authorize GitHub” link above, approve access on GitHub, and return to ONE AI. I’ll continue from here."
          }]);
          return;
        }
        if (availableRepositories.length) {
          setMessages(current => [...current, { role: "assistant", content: (ar
            ? "حساب GitHub مفوّض بالفعل. المستودعات المتاحة لهذا الحساب:\\n"
            : "GitHub is already authorized. Repositories available to this account:\\n"
          ) + availableRepositories.map(repo => "• " + repo.fullName).join("\\n") }]);
          return;
        }
        setMessages(current => [...current, { role: "assistant", content: ar
          ? "تعذر بدء التفويض. تأكد من تسجيل الدخول إلى ONE AI، ثم أعد طلب التفويض. لم يتم إجراء أي تغيير على GitHub."
          : "I couldn’t start GitHub authorization. Make sure you are signed in to ONE AI, then request authorization again. GitHub was not changed."
        }]);
        return;
      }

      const namedRepository = availableRepositories.find(repo =>
        value.toLowerCase().includes(repo.fullName.toLowerCase()) ||
        value.toLowerCase().includes((repo.fullName.split("/").pop() || "").toLowerCase())
      );
      const chosen = selectedRepo && availableRepositories.some(repo => repo.id === selectedRepo.id)
        ? selectedRepo
        : namedRepository || (availableRepositories.length === 1 ? availableRepositories[0] : null);
      if (!wantsChange && !wantsInspect && namedRepository) {
        setSelectedRepo(namedRepository);
        setMessages(current => [...current, { role: "assistant", content: (ar ? "تم اختيار المستودع " : "Selected repository: ") + namedRepository.fullName + (ar ? ". أخبرني الآن بما تريد فحصه أو تنفيذه." : ". Tell me what you want me to inspect or change.") }]);
        return;
      }
      if (namedRepository && namedRepository.id !== selectedRepo?.id) setSelectedRepo(namedRepository);

      if (!wantsChange && !wantsInspect) {
        const answer = await askModel(next.slice(0, -1), (ar ? "أجب كمساعد GitHub وبرمجة خبير، بمحادثة طبيعية مباشرة. لا تطلب اختيار مستودع ما لم تتطلبه المهمة. لا تدّع تنفيذ أي إجراء.\n\nسؤال المستخدم: " : "Answer as a helpful GitHub and software engineering specialist in natural natural language. Do not require a repository unless the task needs one. Do not claim any action was performed.\n\nUser: ") + value);
        setMessages(current => [...current, { role: "assistant", content: answer }]); return;
      }

      if (!chosen) {
        if (currentAuthorizationUrl) {
          try { window.sessionStorage.setItem("one-ai:github-pending", JSON.stringify({ text: value, at: Date.now() })); } catch { /* Authorization still works; the user can resend the request if storage is unavailable. */ }
        }
        const reply = currentAuthorizationUrl
          ? (ar ? "أحتاج إلى تفويض حساب GitHub الخاص بك قبل الوصول إلى المستودعات. افتح رابط التفويض أعلاه، ثم أرسل طلبك مرة أخرى." : "I need your GitHub authorization before accessing repositories. Open the authorization link above, then send your request again.")
          : availableRepositories.length > 1
            ? (ar ? "وجدت عدة مستودعات في حسابك. اكتب اسم المستودع المطلوب هنا في المحادثة، وسأتابع الفحص أو التعديل عليه." : "I found multiple repositories in your account. Type the repository name here in the main chat and I’ll continue.")
            : (ar ? "لم أجد مستودعاً متاحاً لهذا الحساب. تحقق من صلاحيات GitHub ثم أعد المحاولة." : "I couldn't find an available repository for this account. Check GitHub app access and try again.");
        setMessages(current => [...current, { role: "assistant", content: reply }]); return;
      }

      setStatus((ar ? "أفحص عينة من " : "Inspecting a limited sample of ") + chosen.fullName + "…");
      const inspectResponse = await fetch("/api/integrations/github/inspect", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ repository: chosen.fullName, ref: chosen.defaultBranch || "main" }) });
      const inspection = await inspectResponse.json();
      if (!inspectResponse.ok) throw new Error(inspection.error || "تعذر فحص المستودع.");
      const context = (inspection.files || []).map((file: { path: string; content: string }) => "\n\n--- FILE: " + file.path + " ---\n" + file.content).join("");
      const prompt = wantsChange
        ? [
            "You are a senior software engineer reviewing a limited repository sample. The user explicitly requested a code change.",
            "Return valid JSON only: { \"summary\": string, \"files\": [{ \"path\": string, \"content\": string, \"summary\": string }], \"tests\": [string], \"risks\": [string] }.",
            "Return complete contents only for files that truly need changing, maximum 5 files. Never delete files. Do not modify secrets, auth, database, CI, package lockfiles, or src/app/api/chat/route.ts. If the sample is insufficient, return JSON with files: [] and explain why in summary.",
            "Repository: " + chosen.fullName + "; base: " + chosen.defaultBranch,
            "User task: " + value,
            "Inspection note: " + inspection.note,
            "Sampled files:" + context
          ].join("\n\n")
        : [
            "You are ONE AI's GitHub code reviewer. Reply naturally in the user's language. Analyze only the sampled files and distinguish observed facts from hypotheses. Do not claim a complete audit or executed tests.",
            "Repository: " + chosen.fullName + "; branch: " + chosen.defaultBranch,
            "User request: " + value,
            "Inspection note: " + inspection.note,
            "Sampled files:" + context
          ].join("\n\n");
      const answer = await askModel(next.slice(0, -1), prompt);
      if (wantsChange) {
        const parsed = parseProposal(answer);
        if (!parsed.files.length) { setMessages(current => [...current, { role: "assistant", content: parsed.summary + (ar ? "\nلم يتم إنشاء تغييرات لأن العينة غير كافية." : "\nNo changes were proposed because the sample was insufficient.") }]); return; }
        setProposal({ ...parsed, repository: chosen.fullName, base: chosen.defaultBranch || "main", task: value });
        setMessages(current => [...current, { role: "assistant", content: (ar ? "هذا اقتراح التعديل على " : "Here is the proposed change for ") + chosen.fullName + ":\n\n" + parsed.summary + "\n\n" + parsed.files.map(file => "• " + file.path + (file.summary ? " — " + file.summary : "")).join("\n") + "\n\n" + (ar ? "الاختبارات المقترحة: " : "Suggested tests: ") + (parsed.tests.join("؛ ") || "—") + "\n\n" + (ar ? "لم يتغير أي ملف بعد. اكتب «أوافق» لإنشاء فرع وحفظ التغييرات وفتح Pull Request، أو «إلغاء»." : "No files have been changed yet. Type “approve” to create a branch, commit the changes, and open a pull request, or “cancel”.") }]);
      } else {
        setMessages(current => [...current, { role: "assistant", content: answer }]);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر إكمال الطلب.");
    } finally { setBusy(false); setStatus(""); onBusyChange(false); }
  }

  return <section style={panel} dir={ar ? "rtl" : "ltr"}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
      <div><b style={{ color: "#70dce8" }}>✳ ONE AI · GitHub</b><div style={{ fontSize: 11, color: "#9aabc0", marginTop: 4 }}>{ar ? "محادثة طبيعية وأدوات GitHub داخل المحادثة الرئيسية" : "Natural chat and GitHub tools inside the main chat"}</div></div>
      <button type="button" onClick={onClose} disabled={loadingRepos || busy || !!pendingRequest.trim()} aria-label={ar ? "إغلاق" : "Close"} style={{ border: 0, background: "transparent", color: "#9aabc0", fontSize: 22, cursor: "pointer" }}>×</button>
    </div>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
      <span style={{ color: "#9aabc0", fontSize: 12 }}>{loadingRepos ? (ar ? "جارٍ فحص اتصال GitHub…" : "Checking GitHub connection…") : repositories.length ? (ar ? repositories.length + " مستودع متاح" : repositories.length + " repositories available") : (ar ? "يمكنك الدردشة دون ربط GitHub" : "Chat without connecting GitHub")}</span>
      {authorizationUrl && <a href={authorizationUrl} style={{ color: "#70dce8", fontSize: 12, fontWeight: 700 }}>{ar ? "تفويض حساب GitHub ↗" : "Authorize GitHub ↗"}</a>}
      <button type="button" onClick={() => void loadRepositories()} disabled={loadingRepos} style={{ border: "1px solid rgba(160,190,230,.22)", background: "#101b2b", color: "#d8e5f4", borderRadius: 8, padding: "7px 10px", fontSize: 11 }}>{ar ? "تحديث المستودعات" : "Refresh repositories"}</button>
    </div>
    {connectionMessage && <p role="status" style={{ color: "#e7c47a", fontSize: 12, lineHeight: 1.7, margin: "0 0 10px" }}>{connectionMessage}</p>}
    {repositories.length > 0 && <p style={{ color: "#9aabc0", fontSize: 11, lineHeight: 1.6, margin: "0 0 12px" }}>{ar ? "المستودعات المتاحة: " : "Available repositories: "}{repositories.map(repo => repo.fullName).join(" · ")}{repositories.length > 1 ? (ar ? " — اكتب اسم المستودع في المحادثة لاختياره." : " — name one in the main chat to select it.") : ""}</p>}
    {status && <p role="status" style={{ color: "#9de8c5", fontSize: 11 }}>{status}</p>}
    {error && <p role="alert" style={{ color: "#ffaaaa", fontSize: 12 }}>{error}</p>}
    {busy && <p role="status" style={{ color: "#9de8c5", fontSize: 12 }}>{ar ? "يجري تنفيذ طلبك من المحادثة الرئيسية…" : "Processing your request from the main chat…"}</p>}
    <p style={{ color: "#8093aa", fontSize: 10, lineHeight: 1.6, margin: "10px 0 0" }}>{ar ? "القراءة محدودة بعينة ملفات. كل كتابة تتطلب موافقتك، وتتم في فرع مستقل مع Pull Request؛ لا دمج تلقائي." : "Inspection reads a limited file sample. Every write requires your approval and goes to an isolated branch and pull request; no automatic merge."}</p>
  </section>;
}
