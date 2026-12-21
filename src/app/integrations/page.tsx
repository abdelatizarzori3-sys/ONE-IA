"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

const services = [
  { name: "GitHub", category: "الكود والمستودعات", description: "إنشاء المستودعات، قراءة الملفات، تجهيز التعديلات وفتح طلبات الدمج.", status: "يتطلب ربط OAuth", icon: "GH" },
  { name: "Vercel", category: "استضافة المواقع", description: "ربط المشاريع، متابعة عمليات البناء، والتحقق من روابط النشر.", status: "يتطلب ربط OAuth", icon: "V" },
  { name: "Railway", category: "الخدمات الخلفية", description: "متابعة الخدمات وقواعد البيانات وسجلات النشر بعد منح الصلاحيات.", status: "يتطلب ربطًا آمنًا", icon: "R" },
  { name: "Render", category: "الخدمات والاستضافة", description: "فحص الخدمات وعمليات النشر والسجلات دون كشف الأسرار.", status: "يتطلب ربطًا آمنًا", icon: "Re" },
];

export default function IntegrationsPage() {
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    authClient.getSession().then(({ data, error }) => {
      if (error || !data?.user) window.location.replace("/auth/sign-in");
    }).finally(() => setChecking(false));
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
        <p style={{ color: "#91a1b8", maxWidth: 720, lineHeight: 1.9 }}>مركز موحّد لربط ONE AI بخدمات التطوير والاستضافة، حتى يتمكن من تنفيذ المهام المصرّح بها ومتابعة نتائجها. هذه المرحلة تعرض خطة الربط فقط؛ لم يتم ربط أي حساب خارجي بعد.</p>
        {checking ? <p style={{ color: "#91a1b8" }}>جارٍ التحقق من الجلسة…</p> : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,240px),1fr))", gap: 16, marginTop: 30 }}>
              {services.map(service => (
                <article key={service.name} style={{ padding: 20, border: "1px solid rgba(160,190,230,.15)", borderRadius: 16, background: "rgba(13,20,32,.92)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ display: "grid", placeItems: "center", width: 42, height: 42, borderRadius: 12, background: "rgba(112,220,232,.12)", color: "#70dce8", fontWeight: 800 }}>{service.icon}</span>
                    <span style={{ color: "#e7c47a", fontSize: 11, border: "1px solid rgba(231,196,122,.25)", padding: "5px 8px", borderRadius: 20 }}>{service.status}</span>
                  </div>
                  <h2 style={{ fontSize: 20, margin: "18px 0 5px" }}>{service.name}</h2>
                  <p style={{ color: "#70dce8", fontSize: 11, margin: 0 }}>{service.category}</p>
                  <p style={{ color: "#91a1b8", fontSize: 13, lineHeight: 1.8, minHeight: 72 }}>{service.description}</p>
                </article>
              ))}
            </div>
            <section style={{ marginTop: 22, padding: 22, border: "1px solid rgba(112,220,232,.18)", borderRadius: 16, background: "rgba(10,25,36,.72)" }}>
              <h2 style={{ margin: "0 0 12px", fontSize: 18 }}>ضوابط التنفيذ الآمن</h2>
              <ul style={{ color: "#b5c4d7", fontSize: 13, lineHeight: 2, paddingRight: 20, margin: 0 }}>
                <li>تُحفظ رموز الوصول في الخادم، ولا تُعرض في المتصفح أو المحادثة.</li>
                <li>تُطلب أقل صلاحيات لازمة لكل خدمة، ويمكن فصل الحساب في أي وقت.</li>
                <li>تحتاج عمليات الكتابة والنشر والحذف أو التي قد تكلّف مالًا إلى موافقة واضحة قبل التنفيذ.</li>
                <li>يسجل النظام نتيجة كل مهمة ورابطها، ثم يجري فحوصًا بعد النشر.</li>
                <li>تبقى المحادثة الحالية ومحرك الردود ونظام تسجيل الدخول خارج نطاق هذا التكامل.</li>
              </ul>
            </section>
            <p style={{ color: "#71839c", fontSize: 12, lineHeight: 1.8, marginTop: 18 }}>ملاحظة: ظهور الخدمة هنا لا يعني أنها متصلة أو قادرة على تنفيذ النشر بعد. يلزم إعداد OAuth أو بيانات اتصال آمنة لكل مزوّد، ثم اختبارها على بيئة غير إنتاجية قبل تفعيلها.</p>
          </>
        )}
      </section>
    </main>
  );
}
