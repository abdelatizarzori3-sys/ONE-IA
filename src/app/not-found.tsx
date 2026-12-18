export default function NotFound() {
  return (
    <main dir="auto" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "radial-gradient(ellipse at 50% 0%,rgba(24,95,145,.2),transparent 45%),#070b13", color: "#f4f7fb", fontFamily: "Arial,sans-serif" }}>
      <section style={{ width: "min(100%,480px)", padding: 30, textAlign: "center", border: "1px solid rgba(112,220,232,.2)", borderRadius: 22, background: "rgba(13,20,32,.96)", boxShadow: "0 25px 90px #0008" }}>
        <div aria-hidden="true" style={{ fontSize: 38, color: "#70dce8" }}>✳</div>
        <p style={{ color: "#70dce8", letterSpacing: 3, fontSize: 12, fontWeight: 700 }}>ONE AI · 404</p>
        <h1 style={{ fontSize: 27, margin: "14px 0 8px" }}>الصفحة غير موجودة</h1>
        <p style={{ color: "#9aabc1", fontSize: 14, lineHeight: 1.8 }}>قد يكون الرابط غير صحيح أو أن الصفحة نُقلت. يمكنك العودة إلى مساحة عمل ONE AI.</p>
        <a href="/" style={{ display: "inline-block", marginTop: 18, padding: "12px 20px", borderRadius: 10, color: "white", fontWeight: 700, textDecoration: "none", background: "linear-gradient(120deg,#32cbd6,#596eea)" }}>العودة إلى ONE AI</a>
      </section>
    </main>
  );
}
