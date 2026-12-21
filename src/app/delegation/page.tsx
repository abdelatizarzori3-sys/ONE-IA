"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Permission = "read" | "create" | "edit" | "publish";
type Site = { id: string; origin: string; label: string; permissions: Permission[]; created_at: string };
const options: { id: Permission; label: string; detail: string }[] = [
  { id: "read", label: "القراءة والاستعراض", detail: "قراءة الصفحات والبيانات التي يسمح الموقع بعرضها." },
  { id: "create", label: "إنشاء", detail: "إنشاء مسودات أو عناصر جديدة." },
  { id: "edit", label: "التعديل", detail: "تعديل العناصر الموجودة بعد موافقتك." },
  { id: "publish", label: "النشر", detail: "نشر المحتوى بعد تأكيدك لكل عملية نشر." },
];
const panel: React.CSSProperties = { border: "1px solid rgba(160,190,230,.16)", borderRadius: 16, background: "rgba(13,20,32,.92)", padding: 20 };
const field: React.CSSProperties = { width: "100%", padding: "12px 14px", borderRadius: 10, border: "1px solid rgba(160,190,230,.22)", background: "#080f1b", color: "#f4f7fb", boxSizing: "border-box" };
const button: React.CSSProperties = { padding: "11px 16px", border: 0, borderRadius: 10, color: "#07121d", fontWeight: 800, background: "linear-gradient(120deg,#70dce8,#8aa5ff)", cursor: "pointer" };

export default function DelegationPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const [permissions, setPermissions] = useState<Permission[]>(["read"]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refresh() {
    const response = await fetch("/api/delegation/sites", { credentials: "same-origin", cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "تعذر تحميل التفويضات.");
    setSites(Array.isArray(data.sites) ? data.sites : []);
  }

  useEffect(() => {
    authClient.getSession().then(({ data, error: sessionError }) => {
      if (sessionError || !data?.user) { window.location.replace("/auth/sign-in"); return; }
      return refresh();
    }).catch(cause => setError(cause instanceof Error ? cause.message : "تعذر تحميل التفويضات."))
      .finally(() => setLoading(false));
  }, []);

  function togglePermission(value: Permission) {
    setPermissions(current => current.includes(value) ? current.filter(item => item !== value) : [...current, value]);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/delegation/sites", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, label, permissions })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر حفظ التفويض.");
      await refresh(); setUrl(""); setLabel(""); setPermissions(["read"]);
      setNotice("تم حفظ الموقع وصلاحياته في حسابك. لم يبدأ أي تنفيذ تلقائي.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر حفظ التفويض."); }
    finally { setSaving(false); }
  }

  async function revoke(id: string) {
    if (!window.confirm("هل تريد إلغاء هذا التفويض؟")) return;
    setError(""); setNotice("");
    try {
      const response = await fetch(`/api/delegation/sites?id=${encodeURIComponent(id)}`, { method: "DELETE", credentials: "same-origin" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر إلغاء التفويض.");
      setSites(current => current.filter(site => site.id !== id));
      setNotice("تم إلغاء التفويض.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر إلغاء التفويض."); }
  }

  return <main dir="rtl" style={{ minHeight: "100vh", padding: "26px clamp(16px,5vw,64px)", background: "radial-gradient(ellipse at 78% 0%,rgba(24,95,145,.18),transparent 38%),#070b13", color: "#f4f7fb", fontFamily: "DM Sans, sans-serif" }}>
    <header style={{ maxWidth: 1050, margin: "0 auto 34px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
      <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 800 }}>✳ ONE AI</a>
      <a href="/integrations" style={{ color: "#aab9cc", textDecoration: "none", fontSize: 13 }}>الاتصالات ←</a>
    </header>
    <section style={{ maxWidth: 1050, margin: "0 auto" }}>
      <p style={{ color: "#70dce8", letterSpacing: 2, fontSize: 11, fontWeight: 800 }}>CONTROLLED WEBSITE DELEGATION</p>
      <h1 style={{ fontSize: "clamp(30px,5vw,46px)", margin: "8px 0" }}>التفويض داخل المواقع</h1>
      <p style={{ color: "#9aabc0", lineHeight: 1.9, maxWidth: 820 }}>أضف المواقع التي تملكها أو لديك إذن صريح للعمل فيها، وحدد ما تسمح لـ ONE AI بفعله. كل تفويض مرتبط بحسابك ويمكن إلغاؤه في أي وقت.</p>

      <form onSubmit={save} style={{ ...panel, marginTop: 24, display: "grid", gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 19 }}>إضافة موقع مصرح به</h2>
        <label style={{ display: "grid", gap: 7, color: "#aebed0", fontSize: 13 }}>اسم الموقع
          <input required maxLength={80} value={label} onChange={event => setLabel(event.target.value)} placeholder="مثال: لوحة إدارة موقعي" style={field}/>
        </label>
        <label style={{ display: "grid", gap: 7, color: "#aebed0", fontSize: 13 }}>رابط الموقع
          <input required type="url" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://example.com" style={field}/>
        </label>
        <div>
          <b style={{ fontSize: 13 }}>الصلاحيات المسموحة</b>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,220px),1fr))", gap: 10, marginTop: 10 }}>
            {options.map(option => <label key={option.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", border: "1px solid rgba(160,190,230,.13)", borderRadius: 12, padding: 12, cursor: "pointer" }}>
              <input type="checkbox" checked={permissions.includes(option.id)} onChange={() => togglePermission(option.id)} style={{ marginTop: 4, accentColor: "#70dce8" }}/>
              <span><b style={{ fontSize: 13 }}>{option.label}</b><small style={{ display: "block", color: "#91a1b8", lineHeight: 1.6, marginTop: 4 }}>{option.detail}</small></span>
            </label>)}
          </div>
        </div>
        <p style={{ color: "#e7c47a", fontSize: 12, lineHeight: 1.8, margin: 0 }}>الحذف، الدفع، إرسال الرسائل، وتغيير إعدادات الأمان ليست صلاحيات تلقائية. وتتطلب الإجراءات الحساسة موافقة منفصلة منك حتى لو كان الموقع مفوضاً.</p>
        {error && <p role="alert" style={{ color: "#ffaaaa", fontSize: 13 }}>{error}</p>}
        {notice && <p role="status" style={{ color: "#80e0b3", fontSize: 13 }}>{notice}</p>}
        <button type="submit" disabled={saving || !permissions.length} style={{ ...button, justifySelf: "start", opacity: saving || !permissions.length ? .6 : 1 }}>{saving ? "جارٍ الحفظ…" : "حفظ التفويض"}</button>
      </form>

      <section style={{ ...panel, marginTop: 18 }}>
        <h2 style={{ fontSize: 19, marginTop: 0 }}>مواقعك المصرح بها ({sites.length})</h2>
        {loading ? <p style={{ color: "#91a1b8" }}>جارٍ التحميل…</p> : sites.length === 0 ? <p style={{ color: "#91a1b8", fontSize: 13 }}>لم تضف أي موقع بعد.</p> : <div style={{ display: "grid", gap: 12 }}>
          {sites.map(site => <article key={site.id} style={{ padding: 15, border: "1px solid rgba(160,190,230,.13)", borderRadius: 12, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div><b>{site.label}</b><p style={{ color: "#70dce8", fontSize: 12, direction: "ltr", textAlign: "right", margin: "5px 0" }}>{site.origin}</p><small style={{ color: "#91a1b8" }}>{(site.permissions || []).map(value => options.find(item => item.id === value)?.label || value).join(" · ")}</small></div>
            <button type="button" onClick={() => void revoke(site.id)} style={{ padding: "9px 12px", border: "1px solid rgba(255,140,140,.35)", borderRadius: 9, background: "transparent", color: "#ffaaaa", cursor: "pointer" }}>إلغاء التفويض</button>
          </article>)}
        </div>}
      </section>

      <section style={{ ...panel, marginTop: 18 }}>
        <h2 style={{ fontSize: 17, marginTop: 0 }}>حدود التنفيذ الحالية</h2>
        <p style={{ color: "#aebed0", fontSize: 13, lineHeight: 1.9, marginBottom: 0 }}>هذه المرحلة تحفظ قائمة المواقع والصلاحيات بأمان لكل حساب، لكنها لا تسجل الدخول تلقائياً إلى أي موقع ولا تتجاوز CAPTCHA أو وسائل الحماية. التنفيذ الفعلي يتطلب موصلاً موثقاً أو واجهة API أو جلسة تفويض رسمية للموقع. لا تُدخل كلمات المرور أو رموز الجلسات هنا.</p>
      </section>
    </section>
  </main>;
}
