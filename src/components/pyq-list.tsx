"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, History, Timer, XCircle, Zap } from "lucide-react";
import { Diagram } from "@/components/diagram";

export type Pyq = {
  id: string;
  label: string;
  source_note: string | null;
  prompt: string;
  passage: string | null;
  options: { id: string; text: string }[];
  correct_answer: string;
  explanation: string;
  solution_steps: string[];
  shortcut: string | null;
  difficulty: string | null;
  diagram: unknown;
  figure: unknown;
};
export type PyqTask = { id: string; kind: string; prompt: string; word_limit: number; minutes: number; marks: number; exam_label: string; tries: number; best: number | null };

function PyqCard({ q, index, showPassage, showFigure, onAnswer }: { q: Pyq; index: number; showPassage: boolean; showFigure: boolean; onAnswer: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const right = picked === q.correct_answer;
  return (
    <article className="pn-example pn-pyq">
      <header>
        <span className="pn-example-num">Q{index + 1}</span>
        <span className="pn-tag pyq">{q.label}</span>
        {q.difficulty && <span className={`pn-tag diff-${q.difficulty}`}>{q.difficulty}</span>}
      </header>
      {showPassage && q.passage && <div className="pn-pyq-passage">{q.passage}</div>}
      {q.figure && showFigure ? <Diagram spec={q.figure} /> : null}
      {(q.figure && !showFigure) || (q.passage && !showPassage) ? <p className="pn-pyq-shared">Uses the same data as the question above.</p> : null}
      <p className="pn-example-q">{q.prompt}</p>
      <div className="pn-pyq-options">
        {q.options.map((o) => {
          const letter = o.id;
          const state = picked === null ? "" : letter === q.correct_answer ? "right" : letter === picked ? "wrong" : "dim";
          return (
            <button type="button" key={letter} className={`pn-pyq-opt ${state}`} disabled={picked !== null} onClick={() => { setPicked(letter); onAnswer(); }}>
              <b>{letter}</b> {o.text}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className={`pn-answer-box ${right ? "" : "miss"}`}>
          {right ? <CheckCircle2 size={18} /> : <XCircle size={18} />} <b>{right ? "Correct!" : `Answer: ${q.correct_answer}`}</b> {q.explanation}
          {!!q.solution_steps?.length && (
            <ol className="pn-steps">
              {q.solution_steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          )}
          {q.shortcut && (
            <div className="pn-shortcut">
              <Zap size={14} /> <b>Shortcut:</b> {q.shortcut}
            </div>
          )}
          {q.diagram ? <Diagram spec={q.diagram} /> : null}
        </div>
      )}
      {q.source_note && <p className="pn-muted pn-small">Source: {q.source_note}</p>}
    </article>
  );
}

/** "Previous years": questions reported from recent bank exams for this topic, to check one by one or take as a timed test. */
export function PyqList({ chapterId, chapterTitle, questions, tasks, onAllAnswered }: { chapterId: string; chapterTitle: string; questions: Pyq[]; tasks: PyqTask[]; onAllAnswered: () => void }) {
  const router = useRouter();
  const [answered, setAnswered] = useState<string[]>([]);
  function answer(id: string) {
    const next = answered.includes(id) ? answered : [...answered, id];
    setAnswered(next);
    if (questions.length && next.length >= questions.length) onAllAnswered();
  }
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function timed() {
    setBusy(true);
    setMsg("");
    const n = Math.min(questions.length, 25);
    const response = await fetch("/api/quiz/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chapter_ids: [chapterId],
        settings: { title: `${chapterTitle} · Previous years`, question_count: n, time_limit_minutes: Math.max(3, Math.ceil(n * 0.75)), difficulty: "mixed", source_type: "pyq", negative_marking: 0.25 },
      }),
    });
    const result = await response.json();
    setBusy(false);
    if (response.ok) router.push(`/quiz/${result.id}`);
    else setMsg(result.error || "Couldn't start the test");
  }

  if (!questions.length && !tasks.length)
    return <p className="pn-muted">Previous-year questions for this topic are being added.</p>;

  return (
    <>
      <div className="pn-card pn-practice-hub">
        <h2>
          <History size={20} /> Asked in recent exams
        </h2>
        <p className="pn-muted">
          These were asked in IBPS, SBI and RRB exams over the last few years. Banks don&apos;t publish their papers, so these are memory-based: candidates recalled them after the exam. The wording is ours; the numbers and answers are checked.
        </p>
        {questions.length > 0 && (
          <button type="button" className="pn-btn pn-btn-primary" disabled={busy} onClick={() => void timed()}>
            <Timer size={15} /> Take all {Math.min(questions.length, 25)} as a timed test ({Math.max(3, Math.ceil(Math.min(questions.length, 25) * 0.75))} min)
          </button>
        )}
        {msg && <p className="pn-note">{msg}</p>}
        {questions.length > 0 && (
          <p className="pn-muted pn-small">
            Answer all {questions.length} below, or take them as a timed test{tasks.length ? ", or write one of the tasks" : ""}, to finish this step. Answered: {answered.length}/{questions.length}
          </p>
        )}
      </div>
      {tasks.length > 0 && (
        <div className="pn-task-list">
          {tasks.map((t, i) => (
            <Link key={t.id} href={`/write?tasks=${t.id}&minutes=${t.minutes}`} className="pn-task">
              <span className="pn-next-num">{i + 1}</span>
              <span>
                <span className="pn-tag pyq">{t.exam_label}</span>
                <b>{t.prompt.length > 160 ? `${t.prompt.slice(0, 160)}…` : t.prompt}</b>
                <small>
                  {t.kind === "comprehension" ? "Comprehension" : t.kind === "letter" ? "Letter" : t.kind === "precis" ? "Précis" : "Essay"} · {t.word_limit} words · {t.minutes} min · {t.marks} marks
                  {t.tries ? ` · written ${t.tries}×${t.best !== null ? `, best ${t.best}/${t.marks}` : ""}` : ""}
                </small>
              </span>
              <ArrowRight size={16} />
            </Link>
          ))}
        </div>
      )}
      {questions.map((q, i) => (
        <PyqCard key={q.id} q={q} index={i} showPassage={i === 0 || questions[i - 1].passage !== q.passage}
          showFigure={i === 0 || JSON.stringify(questions[i - 1].figure) !== JSON.stringify(q.figure)}
          onAnswer={() => answer(q.id)}
        />
      ))}
    </>
  );
}
