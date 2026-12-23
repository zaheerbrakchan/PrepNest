"use client";
import { useState } from "react";
import { Sparkles, Send, X } from "lucide-react";
import { Markdown } from "@/components/markdown";
import { Diagram } from "@/components/diagram";

type Target = { kind: "question"; attemptId: string; position: number } | { kind: "topic"; chapterId: string; section: string };

const QUICK = {
  question: ["Explain like I'm a child 🧒", "Why is my answer wrong?", "Show the fastest shortcut", "Give me a similar example"],
  topic: ["Explain like I'm a child 🧒", "Give me a real-life example", "Show one more solved example", "I'm confused about the shortcut"],
};

export function ExplainSimpler({ target, aiEnabled, label = "Explain simpler", canDraw = false }: { target: Target; aiEnabled: boolean; label?: string; canDraw?: boolean }) {
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState("");
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState<{ q: string; a: string; d?: unknown }[]>([]);
  const [error, setError] = useState("");

  async function ask(text: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/ai/explain", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...target, request: text }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Couldn't get an explanation");
      setAnswers((list) => [...list, { q: text || "Explain it more simply", a: result.answer, d: result.diagram }]);
      setRequest("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't get an explanation");
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <button type="button" className="pn-ai-trigger" onClick={() => setOpen(true)}>
        <Sparkles size={15} /> {label}
      </button>
    );

  return (
    <div className="pn-ai-panel">
      <div className="pn-ai-head">
        <span>
          <Sparkles size={16} /> Your tutor
        </span>
        <button type="button" className="pn-icon-btn" onClick={() => setOpen(false)} aria-label="Close">
          <X size={16} />
        </button>
      </div>
      {!aiEnabled ? (
        <p className="pn-muted">
          The tutor switches on soon. Everything else works without it.
        </p>
      ) : (
        <>
          {answers.map((item, i) => (
            <div className="pn-ai-answer" key={i}>
              <div className="pn-ai-q">{item.q}</div>
              <Markdown text={item.a} />
              {item.d ? <Diagram spec={item.d} compact /> : null}
            </div>
          ))}
          {busy && <div className="pn-ai-thinking"><span /><span /><span /> Thinking of a simpler way…</div>}
          <div className="pn-chips">
            {(canDraw ? [...QUICK[target.kind].slice(0, 1), "Draw it as a diagram", ...QUICK[target.kind].slice(1)] : QUICK[target.kind]).map((q) => (
              <button type="button" key={q} disabled={busy} className="pn-chip" onClick={() => void ask(q)}>
                {q}
              </button>
            ))}
          </div>
          <form
            className="pn-ai-form"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(request.trim());
            }}
          >
            <input value={request} onChange={(e) => setRequest(e.target.value)} placeholder="Or type what's confusing you…" maxLength={500} />
            <button disabled={busy} className="pn-btn pn-btn-primary" aria-label="Ask">
              <Send size={15} />
            </button>
          </form>
          {error && <p className="pn-error">{error}</p>}
        </>
      )}
    </div>
  );
}
