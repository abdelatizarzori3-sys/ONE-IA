"use client";

import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("ONE AI page error:", error);
  }, [error]);

  return (
    <main dir="auto" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "radial-gradient(ellipse at 50% 0%,rgba(24,95,145,.2),transparent 45%),#070b13", color: "#f4f7fb", fontFamily: "Arial,sans-serif" }}>
      <section style={{ width: "min(100%,480px)", padding: 30, textAlign: "center", border: "1px solid rgba(112,220,232,.2)", borderRadius: 22, background: "rgba(13,20,32,.96)", boxShadow: "0 25px 90px #0008" }}>
        <div aria-hidden="true" style={{ fontSize: 38, color: "#70dce8" }}>✳</div>
        <h1 style={{ fontSize: 25, margin: "16px 0 8px" }}>حدث خطأ غير متوقع</h1>
        <p style={{ color: "#9aabc1", fontSize: 14, lineHeight: 1.8 }}>تعذر تحميل هذا الجزء من ONE AI. يمكنك إعادة المحاولة أو العودة إلى الصفحة الرئيسية. لم يتم حذف محادثاتك المحفوظة.</p>
        <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10, marginTop: 22 }}>
          <button onClick={() => reset()} style={{ padding: "12px 18px", border: 0, borderRadius: 10, color: "white", fontWeight: 700, cursor: "pointer", background: "linear-gradient(120deg,#32cbd6,#596eea)" }}>إعادة المحاولة</button>
          <a href="/" style={{ padding: "12px 18px", border: "1px solid rgba(160,190,230,.2)", borderRadius: 10, color: "#c7d6e8", textDecoration: "none" }}>العودة للرئيسية</a>
        </div>
      </section>
    </main>
  );
}
