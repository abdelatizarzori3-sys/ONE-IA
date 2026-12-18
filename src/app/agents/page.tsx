"use client";

import { FormEvent, useEffect, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Agent = { id: string; name: string; description: string; instructions: string; model: string };

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function refresh() {
    const response = await fetch("/api/agents");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load agents.");
    setAgents(data.agents || []);
  }

  useEffect(() => {
    authClient.getSession().then(({ data, error: sessionError }) => {
      if (sessionError || !data?.user) {
        window.location.replace("/auth/sign-in");
        return;
      }
      return refresh();
    }).catch(e => setError(e instanceof Error ? e.message : "Could not load agents.")).finally(() => setLoading(false));
  }, []);

  function reset() { setName(""); setDescription(""); setInstructions(""); setEditing(null); }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setSuccess("");
    try {
      const response = await fetch(editing ? `/api/agents/${editing}` : "/api/agents", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, instructions })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save agent.");
      await refresh();
      reset();
      setSuccess(editing ? "Agent updated." : "Agent created.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save agent."); }
    finally { setSaving(false); }
  }

  function edit(agent: Agent) {
    setEditing(agent.id); setName(agent.name); setDescription(agent.description); setInstructions(agent.instructions);
    setSuccess(""); setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this agent? This cannot be undone.")) return;
    setError(""); setSuccess("");
    try {
      const response = await fetch(`/api/agents/${id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete agent.");
      setAgents(current => current.filter(agent => agent.id !== id));
      if (editing === id) reset();
      setSuccess("Agent deleted.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not delete agent."); }
  }

  return <main style={{ minHeight: "100vh", padding: "28px clamp(18px,5vw,64px)", background: "radial-gradient(ellipse at 75% 0%,rgba(24,95,145,.16),transparent 38%),#070b13", color: "#f4f7fb", fontFamily: "DM Sans, sans-serif" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, marginBottom: 40 }}>
      <a href="/" style={{ color: "#70dce8", textDecoration: "none", fontWeight: 700, letterSpacing: 1 }}>✳ ONE AI</a>
      <a href="/" style={{ color: "#aab9cc", textDecoration: "none", fontSize: 13 }}>← Back to workspace</a>
    </header>
    <section style={{ maxWidth: 1080, margin: "0 auto" }}>
      <p style={{ color: "#70dce8", letterSpacing: 2, fontSize: 11, fontWeight: 700 }}>PERSONAL AI WORKFORCE</p>
      <h1 style={{ fontSize: "clamp(30px,5vw,46px)", margin: "10px 0" }}>AI Agents</h1>
      <p style={{ color: "#91a1b8", maxWidth: 650, lineHeight: 1.7 }}>Create focused assistants with their own instructions. Each agent belongs to your account and can be selected when starting a conversation.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,340px),1fr))", gap: 22, marginTop: 32 }}>
        <form onSubmit={save} style={panel}>
          <h2 style={{ fontSize: 18, marginTop: 0 }}>{editing ? "Edit agent" : "Create an agent"}</h2>
          <label style={label}>Agent name</label>
          <input required maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Research analyst" style={field}/>
          <label style={label}>Short description</label>
          <input maxLength={240} value={description} onChange={e => setDescription(e.target.value)} placeholder="What should this agent help with?" style={field}/>
          <label style={label}>Instructions</label>
          <textarea required maxLength={12000} rows={8} value={instructions} onChange={e => setInstructions(e.target.value)} placeholder="Describe the role, goals, style, and rules for this agent…" style={{ ...field, resize: "vertical", lineHeight: 1.6 }}/>
          <p style={{ color: "#71839c", fontSize: 11, margin: "7px 0 16px" }}>{instructions.length.toLocaleString()} / 12,000 characters</p>
          {error && <p role="alert" style={{ color: "#ffaaaa", fontSize: 12 }}>{error}</p>}
          {success && <p role="status" style={{ color: "#80e0b3", fontSize: 12 }}>{success}</p>}
          <div style={{ display: "flex", gap: 9 }}>
            <button disabled={saving} type="submit" style={primary}>{saving ? "Saving…" : editing ? "Save changes" : "Create agent"}</button>
            {editing && <button type="button" onClick={reset} style={secondary}>Cancel</button>}
          </div>
        </form>
        <section style={panel}>
          <h2 style={{ fontSize: 18, marginTop: 0 }}>Your agents <span style={{ color: "#71839c", fontSize: 12, fontWeight: 400 }}>({agents.length})</span></h2>
          {loading ? <p style={{ color: "#91a1b8" }}>Loading your agents…</p> : agents.length === 0 ? <div style={{ padding: "35px 10px", textAlign: "center", color: "#91a1b8" }}><div style={{ fontSize: 34, color: "#70dce8" }}>✧</div><b style={{ color: "#eaf2fb" }}>No agents yet</b><p style={{ fontSize: 12, lineHeight: 1.7 }}>Create your first focused assistant using the form.</p></div> : <div style={{ display: "grid", gap: 12 }}>
            {agents.map(agent => <article key={agent.id} style={{ border: "1px solid rgba(160,190,230,.12)", borderRadius: 13, padding: 15, background: "#0a1320" }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
                <div><b>{agent.name}</b><p style={{ color: "#91a1b8", fontSize: 12, lineHeight: 1.6, margin: "6px 0 0" }}>{agent.description || "Custom ONE AI assistant"}</p></div>
                <span style={{ color: "#70dce8" }}>✧</span>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
                <a href={`/?agent=${agent.id}`} style={smallPrimary}>Use agent ↗</a>
                <button onClick={() => edit(agent)} style={smallButton}>Edit</button>
                <button onClick={() => void remove(agent.id)} style={smallButton}>Delete</button>
              </div>
            </article>)}
          </div>}
        </section>
      </div>
    </section>
  </main>;
}

const panel = { padding: 22, border: "1px solid rgba(160,190,230,.15)", borderRadius: 18, background: "rgba(13,20,32,.92)", boxShadow: "0 18px 55px #0004" };
const label = { display: "block", color: "#aebdd0", fontSize: 12, margin: "16px 0 7px" };
const field = { width: "100%", boxSizing: "border-box" as const, padding: "12px 13px", borderRadius: 10, border: "1px solid rgba(160,190,230,.2)", background: "#08111d", color: "#f4f7fb", outline: "none", fontSize: 13 };
const primary = { padding: "12px 16px", border: 0, borderRadius: 9, color: "white", fontWeight: 700, cursor: "pointer", background: "linear-gradient(120deg,#32cbd6,#596eea)" };
const secondary = { padding: "12px 16px", border: "1px solid rgba(160,190,230,.2)", borderRadius: 9, color: "#b8c7da", background: "transparent", cursor: "pointer" };
const smallPrimary = { padding: "8px 10px", borderRadius: 8, color: "#07111a", background: "#70dce8", textDecoration: "none", fontSize: 11, fontWeight: 700 };
const smallButton = { padding: "8px 10px", borderRadius: 8, color: "#b8c7da", background: "transparent", border: "1px solid rgba(160,190,230,.18)", fontSize: 11, cursor: "pointer" };
