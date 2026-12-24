"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Send, Sparkles, Timer } from "lucide-react";

const KIND_LABEL: Record<string, string> = { essay: "Essay", comprehension: "Comprehension", letter: "Letter", precis: "Précis" };
type Task = { id: string; kind: string; prompt: string; passage: string | null; word_limit: number; marks: number };
type Feedback = {
  score: number;
  verdict: string;
  strengths: string[];
  improvements: string[];
  missed_points: string[];
  corrected_lines: { original: string; better: string }[];
};
type Result = { words: number; feedback: Feedback | null; aiError: string; model_answer: string; points: string[]; marks: number };

const countWords = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** Timed writing with a live word count; after submitting, shows the AI's marks (if on), the model answer and the key points. */
export function WritingTest({ title, tasks, minutes, aiEnabled }: { title: string; tasks: Task[]; minutes: number; aiEnabled: boolean }) {
  const [answers, setAnswers] = useState<string[]>(() => tasks.map(() => ""));
  const [current, setCurrent] = useState(0);
  const [left, setLeft] = useState(minutes * 60);
  const [results, setResults] = useState<Result[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(0);
  const sent = useRef(false);

  const submit = useCallback(async () => {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    setError("");
    const seconds = Math.round((Date.now() - started.current) / 1000);
    try {
      const out: Result[] = [];
      for (let i = 0; i < tasks.length; i++) {
        const response = await fetch("/api/write/submit", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ taskId: tasks[i].id, answer: answers[i], seconds: Math.round(seconds / tasks.length) }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Couldn't save your answer");
        out.push(result);
      }
      setResults(out);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      sent.current = false;
      setError(e instanceof Error ? e.message : "Couldn't save your answer");
    } finally {
      setBusy(false);
    }
  }, [answers, tasks]);

  useEffect(() => {
    started.current = Date.now();
  }, []);
  useEffect(() => {
    if (results) return;
    const id = setInterval(() => {
      const remaining = Math.max(0, minutes * 60 - Math.floor((Date.now() - started.current) / 1000));
      setLeft(remaining);
      if (remaining === 0) void submit();
    }, 1000);
    return () => clearInterval(id);
  }, [minutes, results, submit]);

  if (results) {
    const total = results.reduce((n, r) => n + (r.feedback?.score ?? 0), 0);
    const max = results.reduce((n, r) => n + r.marks, 0);
    const marked = results.some((r) => r.feedback);
    return (
      <div className="pn-write">
        <section className="pn-card">
          <p className="pn-kicker">{title}</p>
          <h1>{marked ? `You scored ${total} / ${max}` : "Answer saved ✓"}</h1>
          <p className="pn-muted">
            {marked
              ? "Read the feedback below, then compare your answer with the model answer."
              : aiEnabled
                ? "Compare your answer with the model answer and tick the key points you covered."
                : "Marking switches on soon. For now, compare with the model answer and tick the points you covered."}
          </p>
        </section>
        {results.map((r, i) => (
          <section key={tasks[i].id} className="pn-card pn-write-result">
            <h2>
              {KIND_LABEL[tasks[i].kind] ?? "Essay"}
              {r.feedback ? ` · ${r.feedback.score} / ${r.marks}` : ""}
            </h2>
            <p className="pn-small pn-muted">
              {r.words} words (limit about {tasks[i].word_limit})
            </p>
            {r.aiError && <p className="pn-note">{r.aiError}</p>}
            {r.feedback && (
              <div className="pn-feedback">
                <p>
                  <Sparkles size={15} /> {r.feedback.verdict}
                </p>
                <div className="pn-grid-2">
                  <div>
                    <h4>What you did well</h4>
                    <ul>{r.feedback.strengths.map((s, k) => <li key={k}>{s}</li>)}</ul>
                  </div>
                  <div>
                    <h4>How to improve</h4>
                    <ul>{r.feedback.improvements.map((s, k) => <li key={k}>{s}</li>)}</ul>
                  </div>
                </div>
                {r.feedback.missed_points.length > 0 && (
                  <>
                    <h4>Points you missed</h4>
                    <ul>{r.feedback.missed_points.map((s, k) => <li key={k}>{s}</li>)}</ul>
                  </>
                )}
                {r.feedback.corrected_lines.length > 0 && (
                  <>
                    <h4>Your sentences, corrected</h4>
                    {r.feedback.corrected_lines.map((c, k) => (
                      <p key={k} className="pn-correction">
                        <s>{c.original}</s>
                        <span>{c.better}</span>
                      </p>
                    ))}
                  </>
                )}
              </div>
            )}
            <details className="pn-fold" open={!r.feedback}>
              <summary>Key points a good answer covers</summary>
              <ul className="pn-checklist">
                {r.points.map((p, k) => (
                  <li key={k}>
                    <label>
                      <input type="checkbox" /> {p}
                    </label>
                  </li>
                ))}
              </ul>
            </details>
            <details className="pn-fold">
              <summary>Model answer</summary>
              <div className="pn-model-answer">{r.model_answer}</div>
            </details>
            <details className="pn-fold">
              <summary>Your answer</summary>
              <div className="pn-model-answer">{answers[i] || "(nothing written)"}</div>
            </details>
          </section>
        ))}
      </div>
    );
  }

  const task = tasks[current];
  const words = countWords(answers[current]);
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  return (
    <div className="pn-write">
      <header className="pn-write-top">
        <div>
          <p className="pn-kicker">{title}</p>
          {tasks.length > 1 && (
            <div className="pn-tabs">
              {tasks.map((t, i) => (
                <button type="button" key={t.id} className={current === i ? "on" : ""} onClick={() => setCurrent(i)}>
                  {countWords(answers[i]) > 0 && <Check size={13} />} {KIND_LABEL[t.kind] ?? "Essay"} ({t.marks})
                </button>
              ))}
            </div>
          )}
        </div>
        <div className={`pn-timer ${left < 60 ? "urgent" : left < minutes * 15 ? "warn" : ""}`}>
          <Timer size={18} />
          <span>
            {mm}:{ss}
          </span>
        </div>
      </header>
      <section className="pn-card">
        <h2 className="pn-write-prompt">{task.prompt}</h2>
        {task.passage && <div className="pn-passage">{task.passage}</div>}
        <textarea
          className="pn-write-box"
          value={answers[current]}
          onChange={(e) => setAnswers((a) => a.map((x, i) => (i === current ? e.target.value : x)))}
          placeholder={task.kind === "precis" ? "Write the précis in your own words, about one third of the passage…" : task.kind === "comprehension" ? "Answer in your own words…" : "Plan for 2–3 minutes, then write: introduction, 2–3 body paragraphs, conclusion…"}
          spellCheck={false}
        />
        <div className="pn-write-foot">
          <span className={words > task.word_limit * 1.2 ? "over" : words >= task.word_limit * 0.8 ? "ok" : ""}>
            {words} / ~{task.word_limit} words
          </span>
          <button type="button" className="pn-btn pn-btn-primary" disabled={busy} onClick={() => void submit()}>
            <Send size={15} /> {busy ? (aiEnabled ? "Marking your answer…" : "Saving…") : tasks.length > 1 ? "Submit paper" : "Submit"}
          </button>
        </div>
        <p className="pn-muted pn-small">Spell-check is off, like the real exam. When the timer ends, your answer is submitted automatically.</p>
        {error && <p className="pn-error">{error}</p>}
      </section>
    </div>
  );
}
