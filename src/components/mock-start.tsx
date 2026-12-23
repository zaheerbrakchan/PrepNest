"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play, Sparkles } from "lucide-react";

/** Starts a saved mock, or asks the AI to write a fresh one. */
export function MockStart({ mockId, ai, exam, label, disabled }: { mockId?: string; ai?: boolean; exam?: string; label: string; disabled?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/mock/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(ai ? { ai: true, exam } : { mockId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not start the mock test");
      router.push(`/quiz/${result.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the mock test");
      setBusy(false);
    }
  }

  return (
    <div className="pn-mock-start">
      <button type="button" className={`pn-btn ${ai ? "pn-btn-soft" : "pn-btn-primary"}`} disabled={busy || disabled} onClick={() => void start()}>
        {ai ? <Sparkles size={15} /> : <Play size={15} />}
        {busy ? (ai ? "Writing your paper… (1–2 minutes)" : "Starting…") : label}
      </button>
      {error && <p className="pn-error pn-small">{error}</p>}
    </div>
  );
}
