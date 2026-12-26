"use client";

import { useEffect } from "react";
import { authClient } from "@/lib/auth/client";

const panel: React.CSSProperties = {
  border: "1px solid rgba(112,220,232,.45)",
  borderRadius: 16,
  background: "rgba(13,20,32,.92)",
  padding: 22,
};

export default function ExecutionPage() {
  useEffect(() => {
    authClient.getSession().then(({ data, error }) => {
      if (error || !data?.user) window.location.replace("/auth/sign-in");
    }).catch(() => window.location.replace("/auth/sign-in"));
  }, []);

  return (
    <main dir="rtl" style={{ minHeight: "100vh", padding: "26px clamp(16px,5vw,64px)", background: "radial-gradient(ellipse at 78% 0%,rgba(24,95,145,.18),transparent 38%),#070b13", color: "#f4f7fb", fontFamily: "DM Sans, sans-serif" }}>
      <header style={{ maxWidth: 900, margin: "0 auto 38px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
        <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 800 }}>✳ ONE AI</a>
        <a href="/" style={{ color: "#aab9cc", textDecoration: "none", fontSize: 13 }}>العودة إلى المحادثة ←</a>
      </header>
      <section style={{ maxWidth: 720, margin: "12vh auto 0" }}>
        <a href="/github-agent" style={{ ...panel, display: "block", textDecoration: "none", color: "inherit" }}>
          <b style={{ color: "#70dce8", fontSize: 20 }}>✧ GitHub</b>
          <p style={{ color: "#c0ccda", lineHeight: 1.9, fontSize: 14 }}>افتح محادثة وكيل GitHub، واكتب المهمة التي تريد تنفيذها بلغة طبيعية. سيفحص الوكيل المستودع ويعرض خطة، ثم يطلب موافقتك قبل إجراء أي تغيير.</p>
          <span style={{ color: "#70dce8", fontSize: 13 }}>فتح محادثة GitHub ←</span>
        </a>
      </section>
    </main>
  );
}
