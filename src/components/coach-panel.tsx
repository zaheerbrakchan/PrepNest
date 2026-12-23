"use client";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Markdown } from "@/components/markdown";

/** Asks the AI coach to read the learner's mock results. The advice is shown here only, never saved. */
export function CoachPanel({ aiEnabled, exam = "prelims" }: { aiEnabled: boolean; exam?: string }) {
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  async function ask() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/ai/coach", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ exam }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The coach couldn't answer");
      setAnswer(result.answer);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The coach couldn't answer");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="pn-card pn-coach">
      <div className="pn-card-head">
        <h2>
          <Sparkles size={18} /> Your coach
        </h2>
      </div>
      {!aiEnabled ? (
        <p className="pn-muted">Your coach switches on soon. Your plan below works without it.</p>
      ) : answer ? (
        <div className="pn-ai-answer">
          <Markdown text={answer} />
        </div>
      ) : (
        <>
          <p className="pn-muted">The coach reads your mock results and mistakes, and tells you in simple words where you lose marks and how to fix it.</p>
          <button type="button" className="pn-btn pn-btn-soft" disabled={busy} onClick={() => void ask()}>
            <Sparkles size={15} /> {busy ? "Reading your results…" : "What am I doing wrong?"}
          </button>
        </>
      )}
      {error && <p className="pn-error">{error}</p>}
    </section>
  );
}
