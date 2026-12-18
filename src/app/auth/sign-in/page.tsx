"use client";

import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth/client";

export default function SignInPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = mode === "signup"
        ? await authClient.signUp.email({ name: name.trim(), email: email.trim(), password })
        : await authClient.signIn.email({ email: email.trim(), password });
      if (result.error) throw new Error(result.error.message || "Authentication failed.");

      // Confirm that the browser received a usable session before navigating away.
      if (mode === "signin") {
        const session = await authClient.getSession();
        if (session.error || !session.data?.user) {
          throw new Error("تم قبول طلب تسجيل الدخول، لكن لم يتم إنشاء جلسة نشطة. حدّث الصفحة وحاول مرة أخرى.");
        }
      }
      window.location.assign("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not complete authentication.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20, background: "radial-gradient(ellipse at 50% 10%,rgba(48,116,175,.2),transparent 45%),#070b13", color: "#f4f7fb", fontFamily: "DM Sans, sans-serif" }}>
      <section style={{ width: "min(100%,430px)", padding: 30, border: "1px solid rgba(160,190,230,.16)", borderRadius: 22, background: "rgba(13,20,32,.94)", boxShadow: "0 25px 90px #0008" }}>
        <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 700, letterSpacing: 1 }}>✳ ONE AI</a>
        <h1 style={{ fontSize: 30, margin: "25px 0 8px" }}>{mode === "signin" ? "Welcome back" : "Create your account"}</h1>
        <p style={{ color: "#91a1b8", fontSize: 13, marginBottom: 24 }}>Your world, in one assistant.</p>
        <form onSubmit={submit} style={{ display: "grid", gap: 13 }}>
          {mode === "signup" && <input required aria-label="Full name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="Full name" style={fieldStyle} />}
          <input required type="email" aria-label="Email address" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email address" style={fieldStyle} />
          <input required type="password" aria-label="Password" minLength={8} autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="Password (at least 8 characters)" style={fieldStyle} />
          {error && <p role="alert" style={{ color: "#ffaaaa", fontSize: 12, lineHeight: 1.5 }}>{error}</p>}
          <button disabled={busy} type="submit" style={{ ...buttonStyle, opacity: busy ? .6 : 1 }}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</button>
        </form>
        <p style={{ color: "#9aa9bd", fontSize: 12, textAlign: "center", marginTop: 22 }}>
          {mode === "signin" ? "New to ONE AI? " : "Already have an account? "}
          <button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); }} style={{ border: 0, background: "none", color: "#70dce8", cursor: "pointer", font: "inherit" }}>
            {mode === "signin" ? "Create an account" : "Sign in"}
          </button>
        </p>
        <p style={{ color: "#64758d", fontSize: 10, textAlign: "center", marginTop: 24 }}>Secure account access powered by Neon Auth.</p>
      </section>
    </main>
  );
}

const fieldStyle = { width: "100%", boxSizing: "border-box" as const, padding: "14px 13px", borderRadius: 10, border: "1px solid rgba(160,190,230,.2)", background: "#0a1320", color: "#f4f7fb", outline: "none", fontSize: 13 };
const buttonStyle = { padding: "14px", border: 0, borderRadius: 10, color: "white", fontWeight: 700, cursor: "pointer", background: "linear-gradient(120deg,#32cbd6,#596eea)" };
