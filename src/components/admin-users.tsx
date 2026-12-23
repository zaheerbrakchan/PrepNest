"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Pencil, Trash2, X } from "lucide-react";

export type AdminUserRow = {
  id: string;
  display_name: string;
  email: string;
  role: "admin" | "learner";
  created_at: string;
  last_active: string | null;
  topics: number;
  answered: number;
  accuracy: number | null;
};

type Mode = { kind: "edit" | "password" | "delete"; user: AdminUserRow } | null;

const when = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

/** Admin-only list of accounts: edit a learner's name or email, set a new password, or delete the account. */
export function AdminUsers({ users }: { users: AdminUserRow[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const learners = users.filter((u) => u.role === "learner");

  function open(kind: "edit" | "password" | "delete", user: AdminUserRow) {
    setMode({ kind, user });
    setName(user.display_name);
    setEmail(user.email);
    setPassword("");
    setError("");
  }

  async function save() {
    if (!mode) return;
    setBusy(true);
    setError("");
    const body =
      mode.kind === "edit"
        ? { action: "member.update", id: mode.user.id, display_name: name, email }
        : mode.kind === "password"
          ? { action: "member.password", id: mode.user.id, password }
          : { action: "member.delete", id: mode.user.id };
    const response = await fetch("/api/admin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) return setError(result.error || "That didn't work. Please try again.");
    setNotice(
      mode.kind === "edit"
        ? `✓ ${name}'s details are saved.`
        : mode.kind === "password"
          ? `✓ New password set for ${mode.user.display_name}. Share it with them.`
          : `✓ ${mode.user.display_name}'s account and progress were deleted.`,
    );
    setMode(null);
    router.refresh();
  }

  return (
    <section className="pn-card pn-users">
      <div className="pn-card-head">
        <h2>Users</h2>
        <span className="pn-muted pn-small">
          {learners.length} learner{learners.length === 1 ? "" : "s"} · 1 admin
        </span>
      </div>
      {notice && <p className="pn-note">{notice}</p>}
      <div className="pn-users-table">
        <table className="pn-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Joined</th>
              <th>Last active</th>
              <th>Topics done</th>
              <th>Answered</th>
              <th>Accuracy</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <b>{u.display_name}</b>
                  {u.role === "admin" && <span className="pn-pill">admin</span>}
                  <small className="pn-users-email">{u.email}</small>
                </td>
                <td>{when(u.created_at)}</td>
                <td>{when(u.last_active)}</td>
                <td>{u.topics}</td>
                <td>{u.answered}</td>
                <td>{u.accuracy === null ? "—" : `${u.accuracy}%`}</td>
                <td className="pn-users-actions">
                  {u.role === "learner" ? (
                    <>
                      <button type="button" title="Edit name or email" onClick={() => open("edit", u)}>
                        <Pencil size={15} />
                      </button>
                      <button type="button" title="Set a new password" onClick={() => open("password", u)}>
                        <KeyRound size={15} />
                      </button>
                      <button type="button" title="Delete account" className="danger" onClick={() => open("delete", u)}>
                        <Trash2 size={15} />
                      </button>
                    </>
                  ) : (
                    <span className="pn-muted pn-small">change yours in Account</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!learners.length && <p className="pn-muted pn-small">No learners yet. Add your friends with the form above.</p>}

      {mode && (
        <div className="pn-modal" role="dialog" aria-modal="true" onClick={() => !busy && setMode(null)}>
          <div className="pn-modal-card" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="pn-modal-x" onClick={() => setMode(null)} aria-label="Close">
              <X size={18} />
            </button>
            {mode.kind === "edit" && (
              <>
                <h3>Edit {mode.user.display_name}</h3>
                <label>
                  Name
                  <input value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <label>
                  Email (they sign in with this)
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </label>
              </>
            )}
            {mode.kind === "password" && (
              <>
                <h3>New password for {mode.user.display_name}</h3>
                <p className="pn-muted pn-small">Their old password stops working straight away. Share the new one with them.</p>
                <label>
                  New password (8+ characters)
                  <input value={password} minLength={8} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
                </label>
              </>
            )}
            {mode.kind === "delete" && (
              <>
                <h3>Delete {mode.user.display_name}?</h3>
                <p className="pn-muted">
                  This removes their account and all their progress, practice and mock results. It can&apos;t be undone.
                </p>
              </>
            )}
            {error && <p className="pn-error">{error}</p>}
            <div className="pn-modal-actions">
              <button type="button" className="pn-btn pn-btn-ghost" onClick={() => setMode(null)} disabled={busy}>
                Cancel
              </button>
              <button type="button" className={`pn-btn ${mode.kind === "delete" ? "pn-btn-danger" : "pn-btn-primary"}`} onClick={() => void save()} disabled={busy}>
                {busy ? "Saving…" : mode.kind === "delete" ? "Delete account" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
