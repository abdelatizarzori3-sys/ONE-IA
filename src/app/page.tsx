"use client";

import { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth/client";
import GitHubAssistant from "@/components/github-assistant";
import { shouldRouteToGitHubIntent } from "@/lib/github-intent";

type Message = { role: "user" | "assistant"; content: string };
type Conversation = { id: string; title: string; updated_at: string };
type Agent = { id: string; name: string; description?: string };
const prompts = ["Research a topic in depth", "Write a professional email", "Build and debug code", "Plan my next project"];

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [agentName, setAgentName] = useState<string>("");
  const [history, setHistory] = useState<Conversation[]>([]);
  const [historyQuery, setHistoryQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [githubOpen, setGithubOpen] = useState(false);
  const [pendingGithubRequest, setPendingGithubRequest] = useState("");
  const handleGithubRequestHandled = useCallback(() => setPendingGithubRequest(""), []);
  const [error, setError] = useState("");
  const [language, setLanguage] = useState<"EN" | "AR">("EN");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [active, setActive] = useState("Home");
  const [mobileNav, setMobileNav] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [attachedName, setAttachedName] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [pendingMessage, setPendingMessage] = useState("");
  const ar = language === "AR";
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("github") !== "connected") return;
    setGithubOpen(true);
    params.delete("github");
    const query = params.toString();
    window.history.replaceState({}, "", window.location.pathname + (query ? "?" + query : "") + window.location.hash);
  }, []);
  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get("agent");
    if (selected) {
      setAgentId(selected);
      setActive("Chat");
      fetch("/api/agents")
        .then(async response => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "Could not load selected agent.");
          const agent = (data.agents || []).find((item: Agent) => item.id === selected);
          if (!agent) throw new Error(ar ? "الوكيل المحدد غير موجود في حسابك." : "The selected agent was not found in your account.");
          setAgentName(agent.name);
          setConversationId(null);
          const isArabic = window.localStorage.getItem("one-ai-language") === "AR";
          const specialty = typeof agent.description === "string" && agent.description.trim()
            ? agent.description.trim()
            : agent.name;
          const introduction = isArabic
            ? `مرحباً! أنا ${agent.name}، وكيلك المتخصص في: ${specialty}.\\n\\nأستطيع مساعدتك في فهم التحديات المرتبطة بهذا المجال، وتحليل المشكلة، واقتراح حلول عملية، وشرح خطوات تنفيذها ومراجعة النتائج معك.\\n\\nابدأ بطرح سؤالك أو وصف المشكلة، وسأتعامل معها من منظور اختصاصي.`
            : `Hello! I'm ${agent.name}, your specialist for: ${specialty}.\\n\\nI can help you understand challenges in this field, analyze problems, propose practical solutions, explain implementation steps, and review the results with you.\\n\\nAsk a question or describe the problem, and I'll approach it from this specialist perspective.`;
          setMessages([{ role: "assistant", content: introduction }]);
          setDraft("");
          setError("");
        })
        .catch(error => setError(error instanceof Error ? error.message : "Could not load selected agent."));
    }
    const savedLanguage = window.localStorage.getItem("one-ai-language");
    const savedTheme = window.localStorage.getItem("one-ai-theme");
    if (savedLanguage === "AR" || savedLanguage === "EN") setLanguage(savedLanguage);
    if (savedTheme === "light" || savedTheme === "dark") { setTheme(savedTheme); document.documentElement.classList.toggle("light-mode", savedTheme === "light"); }
  }, []);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const githubEntry = params.get("github");
    if (githubEntry === "connected" || githubEntry === "open") {
      setGithubOpen(true);
      setActive("Chat");
      if (githubEntry === "connected") {
        try {
          const raw = window.sessionStorage.getItem("one-ai:github-pending");
          if (raw) {
            const saved = JSON.parse(raw) as { text?: string; at?: number };
            if (typeof saved.text === "string" && saved.text.trim() && typeof saved.at === "number" && Date.now() - saved.at < 10 * 60 * 1000) {
              setBusy(true);
              setPendingGithubRequest(saved.text);
            }
            window.sessionStorage.removeItem("one-ai:github-pending");
          }
        } catch { /* Continue without restoring a pending task if session storage is unavailable. */ }
      }
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);
  function changeLanguage(next: "EN" | "AR") { setLanguage(next); window.localStorage.setItem("one-ai-language", next); }
  function toggleTheme() { const next = theme === "dark" ? "light" : "dark"; setTheme(next); document.documentElement.classList.toggle("light-mode", next === "light"); window.localStorage.setItem("one-ai-theme", next); }

  async function send(text = draft) {
    const value = text.trim();
    if (!value || busy) return;
    // Let the authenticated server endpoint be the source of truth.
    // A client-side getSession() preflight can briefly report a stale session
    // and incorrectly reopen the sign-in dialog even when the cookie is valid.
    const githubIntent = shouldRouteToGitHubIntent(value, messages);
    if (githubIntent) {
      setDraft(""); setAttachedName(""); setError(""); setActive("Chat");
      setBusy(true); setGithubOpen(true); setPendingGithubRequest(value);
      return;
    }
    const next: Message[] = [...messages, { role: "user", content: value }];
    setDraft(""); setAttachedName(""); setError(""); setBusy(true); setActive("Chat");
    try {
      const response = await fetch("/api/chat", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next.slice(-16), conversationId, agentId }) });
      const responseText = await response.text();
      let data: { error?: string; answer?: string; conversationId?: string };
      try {
        data = JSON.parse(responseText);
      } catch {
        throw new Error(response.ok
          ? "أعاد الخادم استجابة غير مفهومة. حاول مرة أخرى."
          : `تعذر الاتصال بالخادم (HTTP ${response.status}).`);
      }
      if (response.status === 401) {
        // Keep the unsent prompt and ask for sign-in only when the server
        // confirms that this request has no authenticated session.
        setPendingMessage(value);
        setAuthError("");
        setAuthMode("signin");
        setAuthOpen(true);
        return;
      }
      if (!response.ok) {
        setMessages(next);
        throw new Error(data.error || `تعذر الاتصال بـ ONE AI (HTTP ${response.status}).`);
      }
      if (typeof data.answer !== "string" || !data.answer.trim()) {
        setMessages(next);
        throw new Error("لم يصل رد صالح من ONE AI.");
      }
      setConversationId(data.conversationId ?? conversationId);
      setMessages([...next, { role: "assistant", content: data.answer }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not connect to ONE AI.");
    } finally { setBusy(false); }
  }
  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    try {
      const result = authMode === "signup"
        ? await authClient.signUp.email({ name: authName.trim(), email: authEmail.trim(), password: authPassword })
        : await authClient.signIn.email({ email: authEmail.trim(), password: authPassword });
      if (result.error) throw new Error(result.error.message || "Authentication failed.");
      // Trust the successful auth response and let the protected chat endpoint
      // validate the newly set cookie. An immediate getSession() can race the
      // cookie update and incorrectly reject a valid sign-in.
      const messageToSend = pendingMessage;
      setAuthOpen(false);
      setAuthPassword("");
      setPendingMessage("");
      if (messageToSend) await send(messageToSend);
    } catch (cause) {
      setAuthError(cause instanceof Error ? cause.message : (ar ? "تعذر إكمال تسجيل الدخول." : "Could not complete authentication."));
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleAttachment(file?: File) {
    if (!file) return;
    const allowed = /\.(txt|md|csv|json|xml|log)$/i.test(file.name);
    if (!allowed) { setError(ar ? "حالياً ندعم الملفات النصية فقط: TXT وMD وCSV وJSON وXML وLOG." : "Text files only for now: TXT, MD, CSV, JSON, XML, and LOG."); return; }
    if (file.size > 10000) { setError(ar ? "الحد الأقصى للملف 10 كيلوبايت في هذه المرحلة." : "The current file limit is 10 KB."); return; }
    try {
      const text = await file.text();
      if (!text.trim()) { setError(ar ? "الملف فارغ." : "The file is empty."); return; }
      const block = "\n\n--- Attached file: " + file.name.replace(/[\r\n]/g, "") + " ---\n" + text.slice(0, 8000) + "\n--- End attached file ---";
      if ((draft + block).length > 12000) { setError(ar ? "محتوى الملف يتجاوز الحد المسموح للرسالة." : "The file content would exceed the message limit."); return; }
      setDraft(current => current + block);
      setAttachedName(file.name);
      setError("");
    } catch {
      setError(ar ? "تعذر قراءة الملف." : "Could not read this file.");
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  async function loadHistory() {
    const response = await fetch("/api/conversations");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load history.");
    setHistory(data.conversations || []);
  }
  async function openConversation(id: string) {
    const response = await fetch(`/api/conversations/${id}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load conversation.");
    setConversationId(id);
    setMessages((data.messages || []).map((m: Message) => ({ role: m.role, content: m.content })));
    setActive("Chat");
  }
  async function renameConversation(id: string, currentTitle: string) {
    const title = window.prompt(ar ? "اكتب العنوان الجديد للمحادثة:" : "Enter a new conversation title:", currentTitle);
    if (title === null) return;
    const cleanTitle = title.trim();
    if (!cleanTitle || cleanTitle.length > 80) {
      setError(ar ? "العنوان يجب أن يكون بين حرف واحد و80 حرفاً." : "Title must be between 1 and 80 characters.");
      return;
    }
    try {
      const response = await fetch(`/api/conversations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: cleanTitle })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not rename conversation.");
      await loadHistory();
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not rename conversation.");
    }
  }
  async function deleteConversation(id: string) {
    if (!window.confirm(ar ? "هل تريد حذف هذه المحادثة نهائياً؟" : "Delete this conversation permanently?")) return;
    try {
      const response = await fetch(`/api/conversations/${id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete conversation.");
      if (conversationId === id) newChat();
      await loadHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete conversation.");
    }
  }
  function newChat() {
    setConversationId(null); setMessages([]); setDraft(""); setError(""); setActive("Chat");
  }
  async function copyConversation() {
    if (!messages.length) return;
    try {
      const transcript = messages.map(message => `${message.role === "user" ? (ar ? "أنت" : "You") : "ONE AI"}:\n${message.content}`).join("\n\n");
      await navigator.clipboard.writeText(transcript);
      setError(ar ? "تم نسخ المحادثة." : "Conversation copied.");
    } catch {
      setError(ar ? "تعذر النسخ. تحقق من أذونات المتصفح." : "Could not copy. Check browser permissions.");
    }
  }
  function exportConversation() {
    if (!messages.length) return;
    const transcript = messages.map(message => `${message.role === "user" ? (ar ? "أنت" : "You") : "ONE AI"}:\n${message.content}`).join("\n\n");
    const blob = new Blob([transcript], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `one-ai-conversation-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }
  function submit(e: FormEvent) { e.preventDefault(); void send(); }
  function keyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
  }
  const nav = ["Home", "Chat", "Explore", "Web Search", "Deep Research", "AI Agents", "Workspace", "History", "Memory", "Execution", "Delegation"];
  return <main className="shell" dir={ar ? "rtl" : "ltr"}>
    <aside className={`sidebar ${mobileNav ? "open" : ""}`}>
      <div className="brand"><span className="brand-mark">✳</span><span>ONE <b>AI</b><small>YOUR WORLD, ONE ASSISTANT</small></span></div>
      <div className="workspace"><span className="avatar">A</span><span>{ar ? "مساحة العمل الشخصية" : "Personal workspace"}<small>{ar ? "الخطة المجانية" : "Free plan"}</small></span><span className="dots">···</span></div>
      <div className="nav-label">{ar ? "مساحة العمل" : "WORKSPACE"}</div>
      {nav.map((item, i) => <button key={item} onClick={() => { setActive(item); setMobileNav(false); if (item === "History") void loadHistory().catch(e => setError(e instanceof Error ? e.message : "Could not load history.")); if (item === "AI Agents") window.location.href = "/agents"; if (item === "Workspace") window.location.href = "/workspace"; if (item === "Explore") window.location.href = "/explore"; if (item === "Web Search") window.location.href = "/search"; if (item === "Deep Research") window.location.href = "/research"; if (item === "Memory") window.location.href = "/memory"; if (item === "Execution") window.location.href = "/execution"; if (item === "Delegation") window.location.href = "/delegation"; if (item === "Home") newChat(); }} className={`nav-item ${active === item ? "selected" : ""}`}><span aria-hidden="true">{["⌂","◌","⌕","🌐","✦","✧","▤","◷","✦","⚡","⇄"][i]}</span>{ar ? ["الرئيسية","المحادثة","استكشف","بحث الويب","البحث العميق","الوكلاء الذكيون","مساحة العمل","السجل","الذاكرة","الويب والتنفيذ","التفويض"][i] : item}</button>)}
      <div className="side-bottom"><button className={`nav-item ${active === "Settings" ? "selected" : ""}`} onClick={() => { setActive("Settings"); setMobileNav(false); }}><span>⚙</span>{ar ? "الإعدادات" : "Settings"}</button>
        <div className="upgrade"><div className="glow-dot">✦</div><b>{ar ? "اكتشف المزيد مع Pro" : "Unlock more with Pro"}</b><p>{ar ? "ذكاء أكبر. إمكانيات أكثر." : "More intelligence. More possibilities."}</p><button onClick={() => setError(ar ? "الخطط ستكون متاحة قريباً." : "Plans will be available soon.")}>{ar ? "استكشف الخطط ↗" : "Explore plans ↗"}</button></div>
        <div className="profile"><span className="avatar">A</span><span>{ar ? "حسابي" : "My account"}<small>{ar ? "الخطة الشخصية" : "Personal plan"}</small></span><span className="dots">···</span></div>
      </div>
    </aside>
    <section className="main">
      <header className="topbar"><button type="button" className="mobile-menu" aria-label={ar ? "فتح القائمة" : "Open navigation"} aria-expanded={mobileNav} onClick={() => setMobileNav(!mobileNav)}><span aria-hidden="true">☰</span></button><div className="crumb">{ar ? "مساحة العمل" : "Workspace"} <span>/</span> {active}</div><div className="top-actions"><button className="icon-btn" onClick={newChat}>{ar ? "محادثة جديدة" : "New chat"}</button><a className="icon-btn" href="/agents">{ar ? "وكلائي" : "My agents"}</a><button className="icon-btn" onClick={() => changeLanguage(ar ? "EN" : "AR")}>{ar ? "English" : "عربي"}</button><button className="icon-btn" onClick={toggleTheme} aria-label={ar ? "تغيير المظهر" : "Toggle theme"}>{theme === "dark" ? "☀" : "☾"}</button><a className="icon-btn" href="/account">{ar ? "حسابي" : "Account"}</a><button className="avatar" onClick={() => { window.location.href = "/account"; }}>A</button></div></header>
      <div className={`content ${messages.length ? "chat-content" : ""}`}>
        {active === "Settings" ? <div className="conversation"><div className="eyebrow"><span className="live-dot"></span>{ar ? "تفضيلاتك" : "YOUR PREFERENCES"}</div><h1 style={{ fontSize: 30, margin: "18px 0 8px" }}>{ar ? "الإعدادات" : "Settings"}</h1><p className="subtitle">{ar ? "خصص تجربة ONE AI على هذا الجهاز." : "Customize your ONE AI experience on this device."}</p><section style={{ maxWidth: 620, display: "grid", gap: 14, marginTop: 28 }}><div className="suggestion" style={{ cursor: "default" }}><span className="suggest-icon">文</span><span style={{ flex: 1 }}><b>{ar ? "لغة الواجهة" : "Interface language"}</b><small style={{ display: "block", opacity: .7, marginTop: 5 }}>{ar ? "اختر لغة العرض" : "Choose your display language"}</small></span><button className="icon-btn" onClick={() => changeLanguage(ar ? "EN" : "AR")}>{ar ? "English" : "العربية"}</button></div><div className="suggestion" style={{ cursor: "default" }}><span className="suggest-icon">◐</span><span style={{ flex: 1 }}><b>{ar ? "المظهر" : "Appearance"}</b><small style={{ display: "block", opacity: .7, marginTop: 5 }}>{ar ? "الوضع الحالي" : "Current theme"}</small></span><button className="icon-btn" onClick={toggleTheme}>{theme === "dark" ? (ar ? "داكن" : "Dark") : (ar ? "فاتح" : "Light")}</button></div><p className="disclaimer">{ar ? "تُحفظ هذه التفضيلات محلياً على هذا الجهاز، ولا تغيّر بيانات حسابك." : "These preferences are saved locally on this device and do not change your account data."}</p></section></div> : active === "History" ? <div className="conversation"><div className="eyebrow"><span className="live-dot"></span>{ar ? "سجل المحادثات" : "CHAT HISTORY"}</div><h2 style={{ fontSize: 25, margin: "18px 0" }}>{ar ? "محادثاتك المحفوظة" : "Your saved conversations"}</h2><input value={historyQuery} onChange={e => setHistoryQuery(e.target.value)} placeholder={ar ? "ابحث في محادثاتك..." : "Search your conversations..."} aria-label={ar ? "البحث في المحادثات" : "Search conversations"} style={{ width: "100%", maxWidth: 560, boxSizing: "border-box", marginBottom: 18, padding: "12px 14px", borderRadius: 12, border: "1px solid rgba(160,190,230,.18)", background: "rgba(13,20,32,.65)", color: "inherit", outline: "none" }} />{history.length === 0 ? <p className="subtitle">{ar ? "لا توجد محادثات محفوظة بعد." : "No saved conversations yet."}</p> : history.filter(item => item.title.toLocaleLowerCase().includes(historyQuery.trim().toLocaleLowerCase())).length === 0 ? <p className="subtitle">{ar ? "لا توجد محادثات تطابق البحث." : "No conversations match your search."}</p> : history.filter(item => item.title.toLocaleLowerCase().includes(historyQuery.trim().toLocaleLowerCase())).map(item => <div key={item.id} className="suggestion" style={{ width: "100%", marginBottom: 9, justifyContent: "flex-start" }}><button onClick={() => void openConversation(item.id).catch(e => setError(e instanceof Error ? e.message : "Could not open conversation."))} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 12, border: 0, background: "transparent", color: "inherit", textAlign: "start", cursor: "pointer" }}><span className="suggest-icon">◷</span><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.title}</span><b>↗</b></button><button type="button" aria-label={ar ? "إعادة تسمية المحادثة" : "Rename conversation"} title={ar ? "إعادة تسمية" : "Rename"} onClick={() => void renameConversation(item.id, item.title)} style={{ border: 0, background: "transparent", color: "#70dce8", cursor: "pointer", padding: "8px 10px" }}>✎</button><button type="button" aria-label={ar ? "حذف المحادثة" : "Delete conversation"} title={ar ? "حذف المحادثة" : "Delete conversation"} onClick={() => void deleteConversation(item.id)} style={{ border: 0, background: "transparent", color: "#e58b96", cursor: "pointer", padding: "8px 10px" }}>×</button></div>)}</div> : messages.length === 0 && active !== "Chat" ? <>
          <div className="eyebrow"><span className="live-dot"></span>{ar ? "مساحة عملك الذكية" : "YOUR INTELLIGENT WORKSPACE"}</div>
          <h1>{ar ? "عالمك، في مساعد واحد." : "Your world, in one assistant."}</h1>
          <p className="subtitle">{ar ? "فكّر، ابحث، اكتب وأنشئ — كل ذلك من مساحة عمل ذكية واحدة." : "Think, research, write and build — all from one intelligent workspace."}</p>
          <div className="orb-wrap"><div className="orb"><div className="orb-core"></div></div><div className="orb-caption">ONE AI <span>•</span> {ar ? "جاهز عندما تكون مستعداً" : "READY WHEN YOU ARE"}</div></div>
          <div className="suggestions">{prompts.map((p, i) => <button key={p} className="suggestion" onClick={() => void send(ar ? ["ابحث بعمق في موضوع","اكتب بريداً إلكترونياً احترافياً","ساعدني في بناء وتصحيح الكود","خطط لمشروعي القادم"][i] : p)}><span className="suggest-icon">{["⌕","✎","⌘","✧"][i]}</span><span>{ar ? ["ابحث بعمق في موضوع","اكتب بريداً احترافياً","أنشئ وصحح الكود","خطط لمشروعك القادم"][i] : p}</span><b>↗</b></button>)}</div>
        </> : <div className="conversation"><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><div className="eyebrow"><span className="live-dot"></span>{agentName ? (ar ? `محادثة مع ${agentName}` : `CHAT WITH ${agentName}`) : (ar ? "محادثة جديدة · ONE AI" : "ONE AI · NEW CHAT")}</div><div style={{ display: "flex", gap: 8 }}><button type="button" className="icon-btn" onClick={() => void copyConversation()}>{ar ? "نسخ المحادثة" : "Copy chat"}</button><button type="button" className="icon-btn" onClick={exportConversation}>{ar ? "تصدير TXT" : "Export TXT"}</button></div></div>{messages.map((m,i) => <article key={i} className={`message ${m.role}`}><div className="message-avatar">{m.role === "user" ? "A" : "✳"}</div><div><div className="message-role">{m.role === "user" ? (ar ? "أنت" : "You") : "ONE AI"}</div><div className="message-text">{m.content}</div></div></article>)}{busy && <div className="thinking"><span></span><span></span><span></span>{ar ? "يفكر ONE AI..." : "ONE AI is thinking..."}</div>}<div ref={bottom}/></div>}
        {githubOpen && <GitHubAssistant ar={ar} onClose={() => setGithubOpen(false)} messages={messages} setMessages={setMessages} conversationId={conversationId} setConversationId={setConversationId} pendingRequest={pendingGithubRequest} onRequestHandled={handleGithubRequestHandled} onBusyChange={setBusy} />}
        <form className="composer" onSubmit={submit}><textarea aria-label={ar ? "اكتب رسالتك إلى ONE AI" : "Write your message to ONE AI"} value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={keyDown} placeholder={ar ? "اسأل أي شيء. ما الذي تريد العمل عليه؟" : "Ask anything. What would you like to work on?"} rows={2} /><div className="composer-footer"><div className="composer-tools"><input ref={fileInput} type="file" accept=".txt,.md,.csv,.json,.xml,.log,text/plain,text/markdown,text/csv,application/json,application/xml" hidden onChange={e => void handleAttachment(e.target.files?.[0])} /><button type="button" aria-label={ar ? "إرفاق ملف نصي" : "Attach a text file"} title={ar ? "إرفاق ملف" : "Attach file"} onClick={() => fileInput.current?.click()}><span aria-hidden="true">＋</span> <span>{ar ? "إرفاق" : "Attach"}</span></button><button type="button" aria-label={ar ? "البحث على الويب" : "Web search"} title={ar ? "البحث على الويب" : "Web search"} onClick={() => { const query = draft.trim(); if (!query) { setError(ar ? "اكتب موضوع البحث أولاً." : "Enter a search topic first."); return; } window.location.href = `/search?q=${encodeURIComponent(query)}`; }}><span aria-hidden="true">◎</span> <span>{ar ? "بحث الويب" : "Web search"}</span></button><button type="button" aria-label={ar ? "البحث العميق" : "Deep research"} title={ar ? "البحث العميق" : "Deep research"} onClick={() => { const query = draft.trim(); if (!query) { setError(ar ? "اكتب موضوع البحث أولاً." : "Enter a research topic first."); return; } window.location.href = `/research?q=${encodeURIComponent(query)}`; }}><span aria-hidden="true">⌕</span> <span>{ar ? "بحث عميق" : "Research"}</span></button><button type="button" aria-label="GitHub" title="GitHub" onClick={() => setGithubOpen(value => !value)} aria-expanded={githubOpen}><span aria-hidden="true">⌘</span> <span>GitHub</span></button></div><button className="send" type="submit" aria-label={ar ? "إرسال الرسالة" : "Send message"} title={ar ? "إرسال" : "Send"} disabled={!draft.trim() || busy}>{busy ? "…" : "↑"}</button></div></form>
        {error && <div className="error-note" role="status">{error}<button type="button" aria-label={ar ? "إغلاق التنبيه" : "Dismiss alert"} onClick={() => setError("")}>×</button></div>}
        <div className="disclaimer">{attachedName ? (ar ? "ملف مرفق: " : "Attached: ") + attachedName + " · " : ""}{ar ? "قد يخطئ ONE AI. تحقق من المعلومات المهمة قبل اتخاذ أي إجراء." : "ONE AI can make mistakes. Verify important information before acting."}</div>
        <div className="footer-stats"><span>✳ {ar ? "مساحة عمل آمنة" : "Secure workspace"}</span><span>•</span><span>{ar ? "صُنع لكل فكرة" : "Built for every idea"}</span><span className="version">ONE AI · 1.0</span></div>
      </div>
    </section>
    {authOpen && <div role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !authBusy) setAuthOpen(false); }} style={{ position: "fixed", inset: 0, zIndex: 1000, display: "grid", placeItems: "center", padding: 18, background: "rgba(2,6,14,.78)", backdropFilter: "blur(12px)" }}>
      <section role="dialog" aria-modal="true" aria-labelledby="one-ai-auth-title" dir={ar ? "rtl" : "ltr"} style={{ width: "min(100%,430px)", boxSizing: "border-box", padding: 28, border: "1px solid rgba(112,220,232,.25)", borderRadius: 22, background: "linear-gradient(160deg,rgba(19,31,49,.98),rgba(8,13,23,.99))", boxShadow: "0 25px 90px #000b", color: "#f4f7fb" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ color: "#70dce8", fontWeight: 800, letterSpacing: 1 }}>✳ ONE AI</span>
          <button type="button" aria-label={ar ? "إغلاق" : "Close"} disabled={authBusy} onClick={() => setAuthOpen(false)} style={{ border: 0, background: "transparent", color: "#aab8cc", fontSize: 24, cursor: "pointer" }}>×</button>
        </div>
        <h2 id="one-ai-auth-title" style={{ fontSize: 25, margin: "22px 0 7px" }}>{authMode === "signin" ? (ar ? "مرحباً بعودتك" : "Welcome back") : (ar ? "أنشئ حسابك" : "Create your account")}</h2>
        <p style={{ color: "#91a1b8", fontSize: 13, margin: "0 0 22px" }}>{ar ? "سجّل الدخول للمتابعة في محادثتك." : "Sign in to continue your conversation."}</p>
        <form onSubmit={submitAuth} style={{ display: "grid", gap: 12 }}>
          {authMode === "signup" && <input required aria-label={ar ? "الاسم الكامل" : "Full name"} autoComplete="name" value={authName} onChange={e => setAuthName(e.target.value)} placeholder={ar ? "الاسم الكامل" : "Full name"} style={authFieldStyle} />}
          <input required type="email" aria-label={ar ? "البريد الإلكتروني" : "Email address"} autoComplete="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder={ar ? "البريد الإلكتروني" : "Email address"} style={authFieldStyle} />
          <input required type="password" aria-label={ar ? "كلمة المرور" : "Password"} minLength={8} autoComplete={authMode === "signin" ? "current-password" : "new-password"} value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder={ar ? "كلمة المرور (8 أحرف على الأقل)" : "Password (at least 8 characters)"} style={authFieldStyle} />
          {authError && <p role="alert" style={{ color: "#ffaaaa", fontSize: 12, lineHeight: 1.5, margin: 0 }}>{authError}</p>}
          <button disabled={authBusy} type="submit" style={{ ...authButtonStyle, opacity: authBusy ? .6 : 1 }}>{authBusy ? (ar ? "يرجى الانتظار…" : "Please wait…") : authMode === "signin" ? (ar ? "تسجيل الدخول" : "Sign in") : (ar ? "إنشاء الحساب" : "Create account")}</button>
        </form>
        <p style={{ color: "#9aa9bd", fontSize: 12, textAlign: "center", margin: "20px 0 0" }}>
          {authMode === "signin" ? (ar ? "ليس لديك حساب؟ " : "New to ONE AI? ") : (ar ? "لديك حساب بالفعل؟ " : "Already have an account? ")}
          <button type="button" onClick={() => { setAuthMode(authMode === "signin" ? "signup" : "signin"); setAuthError(""); }} style={{ border: 0, background: "none", color: "#70dce8", cursor: "pointer", font: "inherit" }}>{authMode === "signin" ? (ar ? "إنشاء حساب" : "Create an account") : (ar ? "تسجيل الدخول" : "Sign in")}</button>
        </p>
      </section>
    </div>}
  </main>;
}

const authFieldStyle = { width: "100%", boxSizing: "border-box" as const, padding: "14px 13px", borderRadius: 10, border: "1px solid rgba(160,190,230,.2)", background: "#0a1320", color: "#f4f7fb", outline: "none", fontSize: 13 };
const authButtonStyle = { padding: "14px", border: 0, borderRadius: 10, color: "white", fontWeight: 700, cursor: "pointer", background: "linear-gradient(120deg,#32cbd6,#596eea)" };
