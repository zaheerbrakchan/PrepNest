"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Flag, Send, Timer, X } from "lucide-react";
import { Diagram } from "@/components/diagram";

type Option = { id: string; text: string };
type Item = {
  position: number;
  prompt: string;
  passage: string | null;
  figure?: unknown;
  options: (Option | string)[];
  difficulty: string;
  user_answer: string | null;
  marked_for_review: boolean;
  time_spent_seconds: number;
  section?: string | null;
};
type MockSection = { key: string; name: string; minutes: number; count: number; from: number; to: number };
type Session = {
  id: string;
  title: string;
  deadline_at: string;
  started_at: string;
  kind?: string;
  current_section?: number;
  settings: { time_limit_minutes?: number; sections?: MockSection[]; parts?: MockSection[] };
  items: Item[];
};

const opt = (raw: Option | string, i: number): Option => (typeof raw === "string" ? { id: String.fromCharCode(65 + i), text: raw } : raw);

export function QuizRunner({ session }: { session: Session }) {
  const router = useRouter();
  const [items, setItems] = useState(session.items);
  const [current, setCurrent] = useState(0);
  const deadline = new Date(session.deadline_at).getTime();
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.floor((deadline - Date.now()) / 1000)));
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const submitted = useRef(false);
  const pendingSave = useRef<Promise<unknown>>(Promise.resolve());
  // Seconds spent on each question, so the report can show where time went.
  const times = useRef<Record<number, number>>(Object.fromEntries(session.items.map((x) => [x.position, x.time_spent_seconds || 0])));
  const [qSeconds, setQSeconds] = useState(0);
  const item = items[current];
  const answered = items.filter((x) => x.user_answer !== null).length;
  const marked = items.filter((x) => x.marked_for_review).length;
  // Mock tests: one separately timed section at a time.
  const isMock = Boolean(session.kind && session.kind !== "practice");
  const sections = session.settings.sections ?? [];
  const sectionIdx = session.current_section ?? 0;
  const section = isMock ? sections[sectionIdx] : undefined;
  const lastSection = !isMock || sectionIdx >= sections.length - 1;
  const totalSecs = (section ? section.minutes : session.settings.time_limit_minutes || 15) * 60;
  // One-timer papers: every section is open; the tabs jump between them.
  const parts = session.settings.parts ?? [];
  const part = parts.find((p) => p.key === item?.section);

  const submit = useCallback(async () => {
    if (submitted.current) return;
    submitted.current = true;
    setBusy(true);
    await pendingSave.current;
    const response = await fetch(`/api/quiz/${session.id}/submit`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ times: times.current }),
    });
    const result = await response.json();
    if (!response.ok) {
      submitted.current = false;
      setBusy(false);
      setMessage(result.error || "Could not submit quiz");
      return;
    }
    router.replace(`/history/${session.id}?fresh=1`);
    router.refresh();
  }, [router, session.id]);

  // Close this section and open the next one (after the last section this submits the mock).
  const advance = useCallback(async () => {
    if (submitted.current) return;
    submitted.current = true;
    setBusy(true);
    await pendingSave.current;
    const response = await fetch(`/api/quiz/${session.id}/next-section`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ from: sectionIdx, times: times.current }),
    });
    const result = await response.json();
    if (!response.ok) {
      submitted.current = false;
      setBusy(false);
      setMessage(result.error || "Could not move to the next section");
      return;
    }
    if (result.status === "in_progress") router.refresh();
    else {
      router.replace(`/history/${session.id}?fresh=1`);
      router.refresh();
    }
  }, [router, session.id, sectionIdx]);

  const finish = isMock ? advance : submit;

  useEffect(() => {
    const id = setInterval(() => {
      const left = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
      setSeconds(left);
      const pos = items[current]?.position;
      if (pos !== undefined && !submitted.current) times.current[pos] = (times.current[pos] || 0) + 1;
      setQSeconds((s) => s + 1);
      if (left === 0) void finish();
    }, 1000);
    return () => clearInterval(id);
  }, [deadline, finish, current, items]);

  const goTo = useCallback((i: number) => {
    setCurrent(Math.max(0, Math.min(i, items.length - 1)));
    setQSeconds(0);
  }, [items.length]);

  function save(next: Item[], idx: number, answer: string | null, isMarked: boolean) {
    setItems(next);
    pendingSave.current = (async () => {
      const response = await fetch(`/api/quiz/${session.id}/answer`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ position: items[idx].position, answer, marked: isMarked }),
      });
      if (!response.ok) {
        const result = await response.json();
        if (result.sectionOver) void advance();
        else setMessage(result.error || "Could not save answer");
      }
    })();
  }

  const choose = useCallback(
    (id: string) => {
      const value = item.user_answer === id ? null : id;
      save(items.map((x, i) => (i === current ? { ...x, user_answer: value } : x)), current, value, item.marked_for_review);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, current, item],
  );

  function mark() {
    const value = !item.marked_for_review;
    save(items.map((x, i) => (i === current ? { ...x, marked_for_review: value } : x)), current, item.user_answer, value);
  }

  // Keyboard: 1-n or A-E choose, ←/→ move, M marks for review.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (confirm || (e.target as HTMLElement)?.tagName === "INPUT") return;
      const k = e.key.toUpperCase();
      const options = item.options.map(opt);
      const byNum = Number(k) >= 1 && Number(k) <= options.length ? options[Number(k) - 1] : undefined;
      const byLetter = options.find((o) => o.id === k);
      if (byNum || byLetter) choose((byNum ?? byLetter)!.id);
      else if (e.key === "ArrowRight") goTo(current + 1);
      else if (e.key === "ArrowLeft") goTo(current - 1);
      else if (k === "M") mark();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  const pct = Math.min(100, (seconds / totalSecs) * 100);
  const options = item.options.map(opt);

  return (
    <main className="pn-quiz">
      <header className="pn-quiz-top">
        <div>
          <span className="pn-kicker">{isMock ? "Mock test" : "Practice"}</span>
          <b>{session.title}</b>
          {isMock && parts.length > 0 && (
            <div className="pn-sections">
              {parts.map((p) => (
                <button type="button" key={p.key} className={`pn-part ${part?.key === p.key ? "now" : ""}`} onClick={() => goTo(items.findIndex((x) => x.section === p.key))}>
                  {p.name} <small>{items.filter((x) => x.section === p.key && x.user_answer !== null).length}/{p.count}</small>
                </button>
              ))}
            </div>
          )}
          {isMock && !parts.length && (
            <div className="pn-sections">
              {sections.map((s, i) => (
                <span key={s.key} className={i < sectionIdx ? "done" : i === sectionIdx ? "now" : ""}>
                  {i < sectionIdx ? "✓ " : ""}
                  {s.name}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className={`pn-timer ${seconds < 60 ? "urgent" : seconds < totalSecs * 0.25 ? "warn" : ""}`}>
          <Timer size={18} />
          {/* The clock ticks between server render and hydration. */}
          <span suppressHydrationWarning>
            {mm}:{ss}
          </span>
          <i style={{ width: `${pct}%` }} />
        </div>
        <button type="button" className="pn-btn pn-btn-primary" disabled={busy} onClick={() => setConfirm(true)}>
          {isMock && !lastSection ? "Next section" : "Submit"} <Send size={14} />
        </button>
      </header>

      <div className="pn-quiz-body">
        <section className="pn-question-area">
          <div className="pn-q-meta">
            <span>
              {section ? (
                <>
                  Question <b>{item.position}</b> · {part?.name ?? section.name} ({current + 1}/{items.length})
                </>
              ) : (
                <>
                  Question <b>{current + 1}</b> of {items.length}
                </>
              )}
            </span>
            <span className={`pn-tag diff-${item.difficulty}`}>{item.difficulty}</span>
            <span className={`pn-q-clock ${qSeconds > 60 ? "slow" : ""}`}>⏱ {qSeconds}s on this question</span>
          </div>
          {item.passage && <div className="pn-passage">{item.passage}</div>}
          {item.figure ? (
            <div className="pn-figure">
              <Diagram spec={item.figure} />
            </div>
          ) : null}
          <article className="pn-question">
            <h2>{item.prompt}</h2>
            <div className="pn-options">
              {options.map((o, i) => (
                <button type="button" key={o.id} className={`pn-option ${item.user_answer === o.id ? "selected" : ""}`} onClick={() => choose(o.id)}>
                  <span className="pn-option-key">{o.id}</span>
                  <span>{o.text}</span>
                  <kbd>{i + 1}</kbd>
                </button>
              ))}
            </div>
          </article>
          <div className="pn-q-actions">
            <button type="button" className="pn-btn pn-btn-ghost" disabled={current === 0} onClick={() => goTo(current - 1)}>
              <ArrowLeft size={15} /> Previous
            </button>
            <button type="button" className={`pn-btn ${item.marked_for_review ? "pn-btn-warn" : "pn-btn-ghost"}`} onClick={mark}>
              <Flag size={15} /> {item.marked_for_review ? "Marked" : "Mark for review"}
            </button>
            {current < items.length - 1 ? (
              <button type="button" className="pn-btn pn-btn-primary" onClick={() => goTo(current + 1)}>
                {item.user_answer ? "Next" : "Skip"} <ArrowRight size={15} />
              </button>
            ) : (
              <button type="button" className="pn-btn pn-btn-primary" onClick={() => setConfirm(true)}>
                {isMock && !lastSection ? "End section" : "Finish"} <Send size={14} />
              </button>
            )}
          </div>
          <p className="pn-muted pn-small pn-center">Tip: press 1–{options.length} to answer, ← → to move, M to mark. Tap a chosen option again to clear it.</p>
          {message && <p className="pn-error">{message}</p>}
        </section>

        <aside className="pn-palette">
          <div className="pn-palette-head">
            <b>Questions</b>
            <span>
              {answered}/{items.length} answered
            </span>
          </div>
          <div className="pn-palette-grid">
            {items.map((x, i) => (
              <button
                type="button"
                key={x.position}
                onClick={() => goTo(i)}
                className={`${current === i ? "current" : ""} ${x.user_answer !== null ? "answered" : ""} ${x.marked_for_review ? "marked" : ""}`}
              >
                {section ? x.position : i + 1}
              </button>
            ))}
          </div>
          <div className="pn-legend">
            <span><i className="answered" /> Answered</span>
            <span><i className="marked" /> For review</span>
            <span><i /> Not answered</span>
          </div>
        </aside>
      </div>

      {confirm && (
        <div className="pn-modal-backdrop" onClick={() => setConfirm(false)}>
          <div className="pn-modal" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="pn-icon-btn pn-modal-x" onClick={() => setConfirm(false)} aria-label="Close">
              <X size={16} />
            </button>
            <h3>{isMock && !lastSection ? `End ${section?.name} now?` : isMock ? "Submit the mock test?" : "Submit your answers?"}</h3>
            <div className="pn-modal-stats">
              <span><b>{answered}</b> answered</span>
              <span><b>{items.length - answered}</b> not answered</span>
              <span><b>{marked}</b> marked</span>
            </div>
            {isMock && !lastSection && <p className="pn-muted">You can&apos;t come back to this section. In the real exam you&apos;d wait for the timer, so use any spare time to check your answers.</p>}
            {items.length - answered > 0 && <p className="pn-muted">Unanswered questions don&apos;t lose marks. Only wrong answers do.</p>}
            <div className="pn-row">
              <button type="button" className="pn-btn pn-btn-ghost" onClick={() => setConfirm(false)}>
                Keep going
              </button>
              <button type="button" className="pn-btn pn-btn-primary" disabled={busy} onClick={() => void finish()}>
                {busy ? "Please wait…" : isMock && !lastSection ? "Yes, next section" : "Yes, submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
