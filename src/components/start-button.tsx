"use client";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/** POSTs to an endpoint that returns { id } of a new attempt, then opens it. */
export function StartButton({ endpoint, body, children, className = "pn-btn pn-btn-primary", busyLabel = "Starting…" }: {
  endpoint: string;
  body: Record<string, unknown>;
  children: ReactNode;
  className?: string;
  busyLabel?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function go() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not start");
      router.push(`/quiz/${result.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start");
      setBusy(false);
    }
  }
  return (
    <span className="pn-mock-start">
      <button type="button" className={className} disabled={busy} onClick={() => void go()}>
        {busy ? busyLabel : children}
      </button>
      {error && <small className="pn-error">{error}</small>}
    </span>
  );
}
