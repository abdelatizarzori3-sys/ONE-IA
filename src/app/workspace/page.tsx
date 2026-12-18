"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

const items = [
  { href: "/", icon: "◌", title: "المحادثة الذكية", en: "AI Chat", description: "ابدأ محادثة جديدة وتابع أفكارك مع ONE AI.", descriptionEn: "Start a conversation and work through your ideas with ONE AI.", tone: "cyan" },
  { href: "/search", icon: "◎", title: "بحث الويب", en: "Web Search", description: "ابحث في الويب واعرض الإجابة مع روابط المصادر.", descriptionEn: "Search the web and review answers with source links.", tone: "blue" },
  { href: "/research", icon: "⌕", title: "البحث العميق", en: "Deep Research", description: "اجمع زوايا متعددة في تقرير منظم وموثق.", descriptionEn: "Combine multiple research angles into a structured report.", tone: "violet" },
  { href: "/agents", icon: "✧", title: "الوكلاء الذكيون", en: "AI Agents", description: "أنشئ وكلاءك وخصص تعليماتهم.", descriptionEn: "Create your own agents and customize their instructions.", tone: "teal" },
  { href: "/memory", icon: "✦", title: "الذاكرة", en: "Memory", description: "أدر المعلومات التي اخترت حفظها لحسابك.", descriptionEn: "Manage the information you choose to save to your account.", tone: "purple" },
  { href: "/explore", icon: "⌘", title: "استكشف القوالب", en: "Explore Templates", description: "استخدم قوالب جاهزة للكتابة والتخطيط والتطوير.", descriptionEn: "Use ready-made templates for writing, planning, and development.", tone: "gold" },
];

export default function WorkspacePage() {
  const [language, setLanguage] = useState<"AR" | "EN">("AR");
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const saved = window.localStorage.getItem("one-ai-language");
    if (saved === "AR" || saved === "EN") setLanguage(saved);
    let active = true;
    authClient.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error || !data?.user) window.location.replace("/auth/sign-in");
      else setChecking(false);
    }).catch(() => {
      if (active) window.location.replace("/auth/sign-in");
    });
    return () => { active = false; };
  }, []);

  const en = language === "EN";
  const toggleLanguage = () => {
    const next = en ? "AR" : "EN";
    setLanguage(next);
    window.localStorage.setItem("one-ai-language", next);
  };

  if (checking) return <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#080f1b", color: "#a8bacd", fontFamily: "Arial,sans-serif" }}>{en ? "Loading your workspace…" : "جارٍ تحميل مساحة عملك…"}</main>;

  return (
    <main dir={en ? "ltr" : "rtl"} style={{ minHeight: "100vh", background: "radial-gradient(ellipse at 50% 0%, rgba(31,93,130,.22), transparent 48%), #080f1b", color: "#f3f7fc", fontFamily: "Arial,sans-serif", padding: "24px clamp(18px,5vw,64px) 56px", boxSizing: "border-box" }}>
      <div style={{ maxWidth: 1120, margin: "0 auto" }}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, paddingBottom: 26, borderBottom: "1px solid rgba(160,190,230,.13)" }}>
          <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 800, letterSpacing: 1.2 }}>✳ ONE AI</a>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <button onClick={toggleLanguage} style={{ border: "1px solid rgba(160,190,230,.2)", background: "#101d2d", color: "#c7d5e6", padding: "9px 13px", borderRadius: 10, cursor: "pointer" }}>{en ? "العربية" : "English"}</button>
            <a href="/" style={{ color: "#aab9cc", textDecoration: "none", fontSize: 13 }}>{en ? "Back to chat" : "العودة إلى المحادثة"} ←</a>
          </div>
        </header>

        <section style={{ padding: "48px 0 30px" }}>
          <div style={{ color: "#70dce8", letterSpacing: 2, fontSize: 11, fontWeight: 700 }}>{en ? "YOUR PERSONAL HUB" : "مساحتك الشخصية"}</div>
          <h1 style={{ fontSize: "clamp(30px,5vw,46px)", margin: "14px 0 10px", letterSpacing: -1 }}>{en ? "Your workspace, connected." : "كل أدواتك في مساحة واحدة."}</h1>
          <p style={{ color: "#91a1b8", maxWidth: 700, lineHeight: 1.9, margin: 0 }}>{en ? "A clear starting point for the tools already available in ONE AI. Choose a workspace and continue where your work takes you." : "بوابتك إلى الأدوات المتاحة حاليًا في ONE AI. اختر مساحة العمل المناسبة وانتقل مباشرة إلى المهمة التي تريد إنجازها."}</p>
        </section>

        <section aria-label={en ? "Workspace tools" : "أدوات مساحة العمل"} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,290px),1fr))", gap: 16, marginTop: 18 }}>
          {items.map(item => (
            <a key={item.href} href={item.href} style={{ display: "block", minHeight: 178, padding: 22, boxSizing: "border-box", textDecoration: "none", color: "inherit", borderRadius: 18, border: "1px solid rgba(145,180,220,.16)", background: "linear-gradient(145deg,rgba(20,37,57,.92),rgba(12,23,38,.88))", boxShadow: "0 14px 38px rgba(0,0,0,.12)", transition: "border-color .2s,transform .2s" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
                <span style={{ width: 42, height: 42, display: "grid", placeItems: "center", borderRadius: 13, background: "rgba(112,220,232,.1)", color: "#70dce8", fontSize: 22 }}>{item.icon}</span>
                <span style={{ color: "#70dce8", fontSize: 18 }}>↗</span>
              </div>
              <h2 style={{ fontSize: 18, margin: "0 0 9px" }}>{en ? item.en : item.title}</h2>
              <p style={{ color: "#91a1b8", fontSize: 13, lineHeight: 1.8, margin: 0 }}>{en ? item.descriptionEn : item.description}</p>
            </a>
          ))}
        </section>

        <p style={{ marginTop: 28, color: "#71839a", fontSize: 12, lineHeight: 1.8 }}>{en ? "Only existing ONE AI features are listed here. External app connections and image/video generation are not presented as active until their integrations are implemented." : "تعرض هذه الصفحة الوظائف الموجودة فقط. لن نعرض ربط التطبيقات الخارجية أو إنشاء الصور والفيديو كوظائف مفعّلة قبل تنفيذ تكاملاتها فعليًا."}</p>
      </div>
    </main>
  );
}
