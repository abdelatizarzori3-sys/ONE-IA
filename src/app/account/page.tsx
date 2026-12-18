"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

export default function AccountPage() {
  const [user, setUser] = useState<{ name?: string | null; email?: string | null } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    authClient.getSession().then(({ data, error: sessionError }) => {
      if (sessionError || !data?.user) {
        window.location.replace("/auth/sign-in");
        return;
      }
      setUser(data.user);
    }).catch(() => window.location.replace("/auth/sign-in"));
  }, []);

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error(result.error.message || "Could not sign out.");
      window.location.assign("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out.");
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20, background: "#070b13", color: "#f4f7fb", fontFamily: "DM Sans, sans-serif" }}>
      <section style={{ width: "min(100%,460px)", padding: 30, border: "1px solid rgba(160,190,230,.16)", borderRadius: 22, background: "#0d1420" }}>
        <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 700 }}>✳ ONE AI</a>
        <h1 style={{ fontSize: 28, margin: "25px 0 8px" }}>Your account</h1>
        <p style={{ color: "#91a1b8", fontSize: 13 }}>Manage your ONE AI session.</p>
        {user ? <div style={{ margin: "24px 0", padding: 16, borderRadius: 12, background: "#101d2d", border: "1px solid rgba(160,190,230,.12)" }}>
          <b>{user.name || "ONE AI user"}</b>
          <p style={{ color: "#9aabc1", fontSize: 13, marginBottom: 0 }}>{user.email}</p>
        </div> : <p style={{ color: "#91a1b8", fontSize: 13 }}>Loading account…</p>}
        {error && <p role="alert" style={{ color: "#ffaaaa", fontSize: 12 }}>{error}</p>}
        <button onClick={signOut} disabled={!user || busy} style={{ width: "100%", padding: 14, border: 0, borderRadius: 10, color: "white", fontWeight: 700, cursor: "pointer", background: "linear-gradient(120deg,#32cbd6,#596eea)", opacity: !user || busy ? .6 : 1 }}>
          {busy ? "Signing out…" : "Sign out"}
        </button>
        <a href="/" style={{ display: "block", textAlign: "center", color: "#70dce8", textDecoration: "none", fontSize: 12, marginTop: 20 }}>Back to ONE AI</a>
      </section>
    </main>
  );
}
