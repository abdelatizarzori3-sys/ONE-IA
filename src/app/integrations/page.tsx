"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

type ProviderStatus = {
  state: "checking" | "connected" | "needs_setup" | "error";
  detail: string;
  count?: number;
};

const initialStatus: Record<string, ProviderStatus> = {
  github: { state: "checking", detail: "جارٍ فحص اتصال GitHub…" },
  vercel: { state: "checking", detail: "جارٍ فحص اتصال Vercel…" },
};

const services = [
  { key: "github", name: "GitHub", category: "الكود والمستودعات", description: "قراءة المستودعات والملفات، ثم اقتراح التعديلات وفتح طلبات الدمج بعد تفعيل صلاحيات الكتابة.", icon: "GH" },
  { key: "vercel", name: "Vercel", category: "استضافة المواقع", description: "قراءة المشاريع والنشرات والسجلات، ثم تنفيذ النشر بعد الموافقة وربط موصل صالح.", icon: "V" },
  { key: "railway", name: "Railway", category: "الخدمات الخلفية", description: "فحص الخدمات وعمليات النشر والسجلات بعد إعداد اتصال آمن.", icon: "R" },
  { key: "render", name: "Render", category: "الخدمات والاستضافة", description: "متابعة الخدمات وعمليات البناء والسجلات بعد إعداد اتصال آمن.", icon: "Re" },
];

function statusLabel(status: ProviderStatus) {
  if (status.state === "checking") return "جارٍ الفحص";
  if (status.state === "connected") return "الاتصال يعمل";
  if (status.state === "needs_setup") return "يحتاج إلى إعداد";
  return "تعذر التحقق";
}

export default function IntegrationsPage() {
  const [checking, setChecking] = useState(true);
  const [statuses, setStatuses] = useState(initialStatus);

  useEffect(() => {
    let active = true;
    async function checkProvider(key: "github" | "vercel", endpoint: string) {
      try {
        const response = await fetch(endpoint, { method: "GET", credentials: "same-origin", cache: "no-store" });
        const data = await response.json();
        if (!active) return;
        if (response.ok && data?.connected === true) {
          const count = key === "github" ? data.repositories?.length : data.projects?.length;
          setStatuses(current => ({ ...current, [key]: { state: "connected", detail: key === "github" ? "تمكن الخادم من قراءة مستودعات GitHub." : "تمكن الخادم من قراءة مشاريع Vercel.", count: typeof count === "number" ? count : undefined } }));
        } else {
          setStatuses(current => ({ ...current, [key]: { state: "needs_setup", detail: data?.error || "الموصل غير متاح لهذه البيئة." } }));
        }
      } catch {
        if (active) setStatuses(current => ({ ...current, [key]: { state: "error", detail: "تعذر الوصول إلى نقطة فحص الاتصال." } }));
      }
    }

    authClient.getSession().then(({ data, error }) => {
      if (error || !data?.user) {
        window.location.replace("/auth/sign-in");
        return;
      }
      void Promise.all([
        checkProvider("github", "/api/integrations/github/repositories"),
        checkProvider("vercel", "/api/integrations/vercel/projects"),
      ]).finally(() => { if (active) setChecking(false); });
    }).catch(() => window.location.replace("/auth/sign-in"));

    return () => { active = false; };
  }, []);

  return (
    <main dir="rtl" style={{ minHeight: "100vh", padding: "28px clamp(18px,5vw,64px)", background: "radial-gradient(ellipse at 75% 0%,rgba(24,95,145,.16),transparent 38%),#070b13", color: "#f4f7fb", fontFamily: "DM Sans, sans-serif" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, marginBottom: 40 }}>
        <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 700, letterSpacing: 1 }}>✳ ONE AI</a>
        <a href="/" style={{ color: "#aab9cc", textDecoration: "none", fontSize: 13 }}>العودة إلى مساحة العمل ←</a>
      </header>
      <section style={{ maxWidth: 1080, margin: "0 auto" }}>
        <p style={{ color: "#70dce8", letterSpacing: 2, fontSize: 11, fontWeight: 700 }}>WEB ACTIONS & CONNECTORS</p>
        <h1 style={{ fontSize: "clamp(30px,5vw,46px)", margin: "10px 0" }}>التطبيقات المتصلة</h1>
        <p style={{ color: "#91a1b8", maxWidth: 720, lineHeight: 1.9 }}>مركز موحّد لربط ONE AI بخدمات التطوير والاستضافة. تُفحص اتصالات GitHub وVercel من الخادم مباشرة؛ ولا نعرض أي رمز وصول أو مفتاح سري في المتصفح.</p>
        {checking && <p role="status" style={{ color: "#91a1b8" }}>جارٍ التحقق من الجلسة والاتصالات…</p>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,240px),1fr))", gap: 16, marginTop: 30 }}>
          {services.map(service => {
            const status = statuses[service.key] || { state: "needs_setup" as const, detail: "لم يتم إعداد فحص لهذا الموصل بعد." };
            const connected = status.state === "connected";
            return (
              <article key={service.key} style={{ padding: 20, border: "1px solid rgba(160,190,230,.15)", borderRadius: 16, background: "rgba(13,20,32,.92)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span style={{ display: "grid", placeItems: "center", width: 42, height: 42, borderRadius: 12, background: "rgba(112,220,232,.12)", color: "#70dce8", fontWeight: 800 }}>{service.icon}</span>
                  <span style={{ color: connected ? "#80e0b3" : status.state === "checking" ? "#aab9cc" : "#e7c47a", fontSize: 11, border: "1px solid rgba(160,190,230,.2)", padding: "5px 8px", borderRadius: 20 }}>{statusLabel(status)}</span>
                </div>
                <h2 style={{ fontSize: 20, margin: "18px 0 5px" }}>{service.name}</h2>
                <p style={{ color: "#70dce8", fontSize: 11, margin: 0 }}>{service.category}</p>
                <p style={{ color: "#91a1b8", fontSize: 13, lineHeight: 1.8, minHeight: 72 }}>{service.description}</p>
                <p style={{ color: connected ? "#80e0b3" : "#e7c47a", fontSize: 12, lineHeight: 1.7, marginBottom: 0 }}>
                  {status.detail}{typeof status.count === "number" ? ` عدد العناصر المقروءة: ${status.count}.` : ""}
                </p>
              </article>
            );
          })}
        </div>
        <section style={{ marginTop: 22, padding: 22, border: "1px solid rgba(112,220,232,.18)", borderRadius: 16, background: "rgba(10,25,36,.72)" }}>
          <h2 style={{ margin: "0 0 12px", fontSize: 18 }}>مستويات الصلاحيات المقترحة</h2>
          <ul style={{ color: "#b5c4d7", fontSize: 13, lineHeight: 2, paddingRight: 20, margin: 0 }}>
            <li><b>قراءة:</b> استعراض الملفات والمشاريع والنشرات والسجلات.</li>
            <li><b>كتابة:</b> إنشاء فروع وملفات وتعديلات وطلبات دمج في النطاق المصرّح به.</li>
            <li><b>نشر:</b> تشغيل نشرات Preview والتحقق منها؛ ونشر Production يتطلب موافقة مستقلة.</li>
            <li><b>إدارة:</b> إدارة إعدادات التكاملات والصلاحيات؛ ولا تشمل كشف الأسرار أو تجاوز موافقات المستخدم.</li>
          </ul>
        </section>
        <section style={{ marginTop: 16, padding: 22, border: "1px solid rgba(160,190,230,.15)", borderRadius: 16, background: "rgba(13,20,32,.72)" }}>
          <h2 style={{ margin: "0 0 12px", fontSize: 18 }}>ضوابط التنفيذ</h2>
          <ul style={{ color: "#b5c4d7", fontSize: 13, lineHeight: 2, paddingRight: 20, margin: 0 }}>
            <li>تُحفظ بيانات الاتصال في Vercel Connect أو الخادم، ولا تُرسل إلى المتصفح أو المحادثة.</li>
            <li>تُستخدم أقل صلاحيات لازمة لكل خدمة، مع إمكانية فصل الاتصال.</li>
            <li>تحتاج عمليات الكتابة والنشر والحذف والتغييرات ذات التكلفة إلى موافقة واضحة.</li>
            <li>تُسجل نتيجة كل مهمة وهدفها ووقتها ورابطها، دون تسجيل الأسرار.</li>
            <li>تبقى المحادثة الحالية ومحرك الردود وتسجيل الدخول خارج نطاق هذا التغيير.</li>
          </ul>
        </section>
        <p style={{ color: "#71839c", fontSize: 12, lineHeight: 1.8, marginTop: 18 }}>حالة الاتصال تعني نجاح فحص القراءة فقط، ولا تعني أن صلاحيات الكتابة أو النشر قد فُعّلت. تُفعّل هذه الصلاحيات بعد مراجعة مستقلة واختبارها في Preview.</p>
      </section>
    </main>
  );
}
