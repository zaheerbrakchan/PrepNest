"use client";
import { useState } from "react";
import { Check, X, Minus, Zap } from "lucide-react";
import { ExplainSimpler } from "@/components/explain-simpler";
import { Diagram } from "@/components/diagram";

type Option = { id: string; text: string };
type Item = {
  position: number;
  prompt: string;
  passage: string | null;
  options: Option[];
  correct_answer: string;
  user_answer: string | null;
  is_correct: boolean | null;
  explanation: string;
  solution_steps: string[];
  shortcut: string | null;
  difficulty: string;
  source_type: string;
  time_spent_seconds: number;
  diagram: unknown;
  figure?: unknown;
  canDraw: boolean;
};

export function ReviewList({ attemptId, items, aiEnabled }: { attemptId: string; items: Item[]; aiEnabled: boolean }) {
  const wrongCount = items.filter((i) => i.user_answer && !i.is_correct).length;
  const [filter, setFilter] = useState(wrongCount ? "wrong" : "all");
  const shown = items.filter((i) =>
    filter === "all" ? true : filter === "wrong" ? i.user_answer && !i.is_correct : filter === "skipped" ? !i.user_answer : i.is_correct,
  );
  const tabs = [
    { k: "all", label: `All (${items.length})` },
    { k: "wrong", label: `Wrong (${wrongCount})` },
    { k: "skipped", label: `Skipped (${items.filter((i) => !i.user_answer).length})` },
    { k: "correct", label: `Correct (${items.filter((i) => i.is_correct).length})` },
  ];
  return (
    <>
      <div className="pn-tabs">
        {tabs.map((t) => (
          <button type="button" key={t.k} className={filter === t.k ? "on" : ""} onClick={() => setFilter(t.k)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="pn-review-list">
        {shown.map((item) => {
          const state = item.is_correct ? "ok" : item.user_answer ? "bad" : "skip";
          return (
            <article className={`pn-review ${state}`} key={item.position}>
              <header>
                <span className="pn-review-state">
                  {state === "ok" ? <Check size={15} /> : state === "bad" ? <X size={15} /> : <Minus size={15} />}
                  Q{item.position} · {state === "ok" ? "Correct" : state === "bad" ? "Wrong" : "Skipped"}
                </span>
                <span className="pn-row-tight">
                  <span className={`pn-tag diff-${item.difficulty}`}>{item.difficulty}</span>
                  {item.source_type === "ai_generated" && <span className="pn-tag">Fresh</span>}
                  {item.source_type === "pyq" && <span className="pn-tag pyq">Past exam</span>}
                  <span className="pn-tag">⏱ {item.time_spent_seconds || 0}s</span>
                </span>
              </header>
              {item.passage || item.figure ? (
                <details className="pn-passage-details" open={Boolean(item.figure)}>
                  <summary>{item.figure ? "Show chart / data" : "Show passage / data"}</summary>
                  {item.passage && <div className="pn-passage">{item.passage}</div>}
                  {item.figure ? <Diagram spec={item.figure} /> : null}
                </details>
              ) : null}
              <h3>{item.prompt}</h3>
              <div className="pn-review-options">
                {item.options.map((o) => (
                  <div
                    key={o.id}
                    className={`pn-review-option ${o.id === item.correct_answer ? "right" : ""} ${o.id === item.user_answer && o.id !== item.correct_answer ? "wrong" : ""}`}
                  >
                    <i>{o.id}</i>
                    <span>{o.text}</span>
                    {o.id === item.correct_answer && <small>Correct answer</small>}
                    {o.id === item.user_answer && o.id !== item.correct_answer && <small>Your answer</small>}
                  </div>
                ))}
              </div>
              <div className="pn-solution">
                <b>Why: </b>
                {item.explanation}
                {item.solution_steps?.length > 0 && (
                  <ol>
                    {item.solution_steps.map((s, i) => <li key={i}>{s}</li>)}
                  </ol>
                )}
                {item.shortcut && (
                  <div className="pn-shortcut">
                    <Zap size={14} /> <b>Shortcut:</b> {item.shortcut}
                  </div>
                )}
              </div>
              {item.diagram ? <Diagram spec={item.diagram} compact /> : null}
              <ExplainSimpler target={{ kind: "question", attemptId, position: item.position }} aiEnabled={aiEnabled} canDraw={item.canDraw} label="Didn't get it? Explain simpler" />
            </article>
          );
        })}
        {!shown.length && <p className="pn-muted">Nothing here. 🎉</p>}
      </div>
    </>
  );
}
