"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";

export function PasswordForm() {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (next !== again) return setMsg({ ok: false, text: "The two new passwords don't match." });
    setBusy(true);
    setMsg(null);
    const response = await fetch("/api/account/password", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ current, next }) });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) return setMsg({ ok: false, text: result.error || "Couldn't change the password." });
    setMsg({ ok: true, text: "✓ Password changed. Use the new one next time you sign in." });
    setCurrent("");
    setNext("");
    setAgain("");
    router.refresh();
  }
  return (
    <form className="pn-card pn-account-form" onSubmit={submit}>
      <h2>
        <KeyRound size={18} /> Change password
      </h2>
      <label>
        Current password
        <input type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
      </label>
      <label>
        New password (8+ characters)
        <input type="password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
      </label>
      <label>
        New password again
        <input type="password" required minLength={8} value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
      </label>
      <button className="pn-btn pn-btn-primary" disabled={busy}>
        {busy ? "Saving…" : "Change password"}
      </button>
      {msg && <p className={msg.ok ? "pn-note" : "pn-error"}>{msg.text}</p>}
    </form>
  );
}
