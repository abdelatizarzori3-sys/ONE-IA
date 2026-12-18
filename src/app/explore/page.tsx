"use client";

import { useMemo, useState } from "react";

type Template = { title: string; description: string; category: string; prompt: string; icon: string };
const templates: Template[] = [
  { title: "Research a topic", description: "Turn a broad question into a structured research brief.", category: "Research", icon: "⌕", prompt: "Research this topic thoroughly. Explain the key concepts, important context, competing viewpoints, and practical implications. Clearly distinguish verified facts from uncertainty: " },
  { title: "Compare options", description: "Evaluate alternatives with clear criteria and trade-offs.", category: "Research", icon: "⚖", prompt: "Compare these options using clear criteria. Show the strengths, weaknesses, costs, risks, and best-fit scenarios, then give a balanced conclusion: " },
  { title: "Write a professional email", description: "Create a clear, polished email for a real situation.", category: "Writing", icon: "✎", prompt: "Write a concise, professional email about this situation. Use a natural tone and include a useful subject line: " },
  { title: "Improve my writing", description: "Make a draft clearer while preserving its meaning.", category: "Writing", icon: "文", prompt: "Improve the clarity, structure, and tone of this text while preserving its meaning and important details. Explain any significant changes: " },
  { title: "Plan a project", description: "Break an idea into milestones, tasks, and risks.", category: "Planning", icon: "✧", prompt: "Turn this idea into a practical project plan with goals, milestones, tasks, dependencies, risks, and measurable success criteria: " },
  { title: "Build a learning plan", description: "Create a realistic path from beginner to confident.", category: "Planning", icon: "▤", prompt: "Create a progressive learning plan for this subject. Include weekly goals, exercises, free learning resources to look for, and ways to measure progress: " },
  { title: "Explain code", description: "Understand unfamiliar code and its moving parts.", category: "Development", icon: "⌘", prompt: "Explain this code step by step. Describe its purpose, inputs, outputs, important functions, and possible edge cases without changing it: " },
  { title: "Debug an issue", description: "Organize symptoms and investigate likely causes.", category: "Development", icon: "⚙", prompt: "Help me debug this issue. First identify likely causes, then propose safe diagnostic steps, and only suggest changes after explaining their impact. Do not remove existing functionality: " },
];
const categories = ["All", "Research", "Writing", "Planning", "Development"];

export default function ExplorePage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [copied, setCopied] = useState("");
  const visible = useMemo(() => templates.filter(item =>
    (category === "All" || item.category === category) &&
    (item.title + " " + item.description + " " + item.category).toLowerCase().includes(query.trim().toLowerCase())
  ), [query, category]);

  async function copyPrompt(item: Template) {
    try {
      await navigator.clipboard.writeText(item.prompt);
      setCopied(item.title);
    } catch {
      setCopied("Clipboard unavailable");
    }
  }

  return <main dir="auto" style={{ minHeight: "100vh", padding: "28px clamp(18px,5vw,64px)", background: "radial-gradient(ellipse at 75% 0%,rgba(24,95,145,.16),transparent 38%),#070b13", color: "#f4f7fb", fontFamily: "DM Sans,Arial,sans-serif" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, marginBottom: 42 }}>
      <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 800, letterSpacing: 1 }}>✳ ONE AI</a>
      <a href="/" style={{ color: "#aab9cc", textDecoration: "none", fontSize: 13 }}>← Back to workspace</a>
    </header>
    <section style={{ maxWidth: 1050, margin: "0 auto" }}>
      <p style={{ color: "#70dce8", letterSpacing: 2, fontSize: 11, fontWeight: 700 }}>DISCOVER WHAT YOU CAN DO</p>
      <h1 style={{ fontSize: "clamp(32px,5vw,48px)", margin: "12px 0 8px", letterSpacing: -1 }}>Explore ONE AI</h1>
      <p style={{ color: "#91a1b8", maxWidth: 650, lineHeight: 1.8 }}>A growing library of practical ways to research, write, plan, and build. Choose a starting point, copy its prompt, and use it in your conversation.</p>
      <div style={{ marginTop: 28, display: "flex", flexWrap: "wrap", gap: 8 }}>
        {categories.map(item => <button key={item} onClick={() => setCategory(item)} aria-pressed={category === item} style={{ padding: "9px 14px", borderRadius: 20, border: category === item ? "1px solid #57d6e2" : "1px solid rgba(160,190,230,.18)", color: category === item ? "#07111a" : "#b8c7da", background: category === item ? "#70dce8" : "rgba(13,20,32,.8)", cursor: "pointer", fontSize: 12 }}>{item}</button>)}
      </div>
      <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search ideas and templates..." aria-label="Search templates" style={{ width: "100%", boxSizing: "border-box", margin: "18px 0 22px", padding: "14px 16px", borderRadius: 12, border: "1px solid rgba(160,190,230,.18)", background: "rgba(13,20,32,.85)", color: "#f4f7fb", outline: "none", fontSize: 13 }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,230px),1fr))", gap: 14 }}>
        {visible.map(item => <article key={item.title} style={{ display: "flex", flexDirection: "column", minHeight: 190, padding: 19, borderRadius: 16, border: "1px solid rgba(160,190,230,.15)", background: "linear-gradient(145deg,rgba(16,28,44,.96),rgba(9,16,27,.96))" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span aria-hidden="true" style={{ color: "#70dce8", fontSize: 23 }}>{item.icon}</span><span style={{ color: "#8194ad", fontSize: 10 }}>{item.category}</span></div>
          <h2 style={{ fontSize: 16, margin: "17px 0 7px" }}>{item.title}</h2>
          <p style={{ color: "#91a1b8", fontSize: 12, lineHeight: 1.7, margin: "0 0 18px" }}>{item.description}</p>
          <button type="button" aria-label={`Copy ${item.title} prompt`} onClick={() => void copyPrompt(item)} style={{ marginTop: "auto", padding: "10px 12px", borderRadius: 9, border: "1px solid rgba(112,220,232,.25)", color: "#8be8ee", background: "rgba(61,171,194,.1)", cursor: "pointer", fontSize: 11, fontWeight: 700 }}>{copied === item.title ? "Copied ✓" : "Copy prompt ↗"}</button>
        </article>)}
      </div>
      {visible.length === 0 && <p style={{ color: "#91a1b8", padding: 24, textAlign: "center" }}>No matching templates. Try another search.</p>}
      <p role="status" aria-live="polite" style={{ minHeight: 20, marginTop: 15, color: "#80e0b3", fontSize: 12 }}>{copied === "Clipboard unavailable" ? "Clipboard access is unavailable in this browser." : copied ? "Prompt copied. Return to your chat and paste it." : ""}</p>
      <p style={{ color: "#667991", fontSize: 11, lineHeight: 1.7, marginTop: 28 }}>These are prompt templates only. They do not activate external search, integrations, or new AI providers, and they do not change your saved conversations.</p>
    </section>
  </main>;
}
