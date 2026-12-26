"use client";

import { useEffect } from "react";
import { authClient } from "@/lib/auth/client";

const panel: React.CSSProperties = { border: "1px solid rgba(160,190,230,.16)", borderRadius: 16, background: "rgba(13,20,32,.92)", padding: 20 };

export default function ExecutionPage() {
  useEffect(() => {
    authClient.getSession().then(({ data, error }) => {
      if (error || !data?.user) window.location.replace("/auth/sign-in");
    }).catch(() => window.location.replace("/auth/sign-in"));
  }, []);

  return <main dir="rtl" style={{ minHeight: "100vh", padding: "26px clamp(16px,5vw,64px)", background: "radial-gradient(ellipse at 78% 0%,rgba(24,95,145,.18),transparent 38%),#070b13", color: "#f4f7fb", fontFamily: "DM Sans, sans-serif" }}>
    <header style={{ maxWidth: 1100, margin: "0 auto 38px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
      <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 800 }}>✳ ONE AI</a>
      <a href="/" style={{ color: "#aab9cc", textDecoration: "none", fontSize: 13 }}>العودة إلى المحادثة ←</a>
    </header>
    <section style={{ maxWidth: 1100, margin: "0 auto" }}>
      <p style={{ color: "#70dce8", letterSpacing: 2, fontSize: 11, fontWeight: 800 }}>ONE AI · WEB & EXECUTION WORKSPACE</p>
      <h1 style={{ fontSize: "clamp(30px,5vw,46px)", margin: "8px 0" }}>مركز الويب والتنفيذ</h1>
      <p style={{ color: "#9aabc0", lineHeight: 1.9, maxWidth: 820 }}>مساحة موحّدة للبحث المباشر والبحث العميق والعمل المفوّض على مستودعات GitHub. تبقى بقية خدمات ONE AI مستقلة كما هي.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,230px),1fr))", gap: 14, margin: "26px 0" }}>
        <a href="/search" style={{ ...panel, textDecoration: "none", color: "inherit" }}><b style={{ color: "#70dce8" }}>⌕ البحث على الويب</b><p style={{ color: "#9aabc0", lineHeight: 1.7, fontSize: 13 }}>بحث حي مع خلاصة وروابط المصادر المتاحة.</p><span style={{ color: "#70dce8", fontSize: 13 }}>فتح محرك البحث ←</span></a>
        <a href="/research" style={{ ...panel, textDecoration: "none", color: "inherit" }}><b style={{ color: "#70dce8" }}>✧ البحث العميق</b><p style={{ color: "#9aabc0", lineHeight: 1.7, fontSize: 13 }}>ثلاثة محاور بحث متوازية ثم تقرير موحد بالمراجع.</p><span style={{ color: "#70dce8", fontSize: 13 }}>بدء دراسة عميقة ←</span></a>
        <a href="/integrations" style={{ ...panel, textDecoration: "none", color: "inherit" }}><b style={{ color: "#70dce8" }}>⇄ الاتصالات</b><p style={{ color: "#9aabc0", lineHeight: 1.7, fontSize: 13 }}>إدارة الخدمات الخارجية وصلاحيات الربط.</p><span style={{ color: "#70dce8", fontSize: 13 }}>إدارة الاتصالات ←</span></a>
      </div>
      <a href="/github-agent" style={{ ...panel, display: "block", maxWidth: 720, margin: "0 auto", textDecoration: "none", color: "inherit", borderColor: "rgba(112,220,232,.45)" }}>
        <b style={{ color: "#70dce8", fontSize: 18 }}>✧ GitHub · وكيل التنفيذ</b>
        <p style={{ color: "#9aabc0", lineHeight: 1.8, fontSize: 13 }}>مدخل واحد إلى محادثة التفويض. اكتب طلبك بلغة طبيعية؛ يتولى الوكيل فحص المستودع وإعداد خطة، ويطلب موافقتك قبل أي كتابة أو فتح Pull Request.</p>
        <span style={{ color: "#70dce8", fontSize: 13 }}>فتح محادثة GitHub ←</span>
      </a>
      <section style={{ ...panel, maxWidth: 720, margin: "18px auto 0" }}>
        <h2 style={{ fontSize: 17, marginTop: 0 }}>حدود التنفيذ</h2>
        <p style={{ color: "#aebed0", fontSize: 13, lineHeight: 1.9, marginBottom: 0 }}>لا يدمج ONE AI التغييرات تلقائياً ولا يكتب في الفرع الأساسي. تُفرض قيود المسارات الحساسة على الخادم، وتُراجع نتائج GitHub Actions قبل الدمج. لا تتغير خدمات البحث أو الاتصالات أو المحادثة الأساسية.</p>
      </section>
    </section>
  </main>;
}
