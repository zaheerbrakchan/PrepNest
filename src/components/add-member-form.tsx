"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";

export function AddMemberForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    const response = await fetch("/api/admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "member.create", display_name: name, email, password, role: "learner" }),
    });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) return setMsg(result.error || "Couldn't add the learner");
    setMsg(`✓ ${name} can now sign in with ${email} and the password you set.`);
    setName("");
    setEmail("");
    setPassword("");
    router.refresh();
  }
  return (
    <form className="pn-card pn-member-form" onSubmit={submit}>
      <h3>
        <UserPlus size={18} /> Add a friend
      </h3>
      <p className="pn-muted">Create a learner account, then share the email and password with them.</p>
      <div className="pn-form-row">
        <input required placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <input required type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input required minLength={8} placeholder="Initial password (8+ chars)" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="pn-btn pn-btn-primary" disabled={busy}>{busy ? "Adding…" : "Add learner"}</button>
      </div>
      {msg && <p className="pn-note">{msg}</p>}
    </form>
  );
}
