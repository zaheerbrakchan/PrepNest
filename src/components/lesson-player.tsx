"use client";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Lightbulb, XCircle, Zap } from "lucide-react";
import { Diagram } from "@/components/diagram";

export type QuickCheck = { prompt: string; options: { id: string; text: string }[]; correct_answer: string; explanation: string; shortcut?: string | null };

export type Slide =
  | { kind: "intro"; title: string; lead: string; more: string[]; analogy?: string }
  | { kind: "idea"; badge: string; title: string; body: string; why?: string; example?: string; exampleLabel?: string; diagram?: unknown }
  | { kind: "check"; question: QuickCheck }
  | { kind: "list"; title: string; emoji: string; items: { title?: string; text: string }[] }
  | { kind: "done"; title: string; body: string };

/** Splits "a = b = c" style worked examples into lines so they read like a calculation in a notebook. */
function ExampleLines({ text }: { text: string }) {
  const lines = text
    .split(/\n|(?<=\.)\s+(?=[A-Z0-9√(])/)
    .filter(Boolean)
    .flatMap((seg) => {
      const parts = seg.split(/\s+=\s+/);
      // "a = b = c = d" becomes a column of "= ..." lines; a single "x = y" stays on one line.
      return parts.length >= 3 ? [parts[0], ...parts.slice(1).map((p) => `= ${p}`)] : [seg];
    });
  return (
    <div className="lp-example-lines">
      {lines.map((l, i) => (
        <div key={i}>{l}</div>
      ))}
    </div>
  );
}

function Check({ q, onAnswered }: { q: QuickCheck; onAnswered: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const right = picked === q.correct_answer;
  return (
    <div className="lp-check">
      <span className="lp-badge check">✋ Try it yourself</span>
      <h2 className="lp-check-q">{q.prompt}</h2>
      <div className="lp-check-options">
        {q.options.map((o) => {
          const state = !picked ? "" : o.id === q.correct_answer ? "right" : o.id === picked ? "wrong" : "dim";
          return (
            <button
              type="button"
              key={o.id}
              disabled={Boolean(picked)}
              className={`lp-check-option ${state}`}
              onClick={() => {
                setPicked(o.id);
                onAnswered();
              }}
            >
              <i>{o.id}</i>
              {o.text}
            </button>
          );
        })}
      </div>
      {picked && (
        <div className={`lp-feedback ${right ? "right" : "wrong"}`}>
          <b>{right ? <><CheckCircle2 size={18} /> Correct! Nice work.</> : <><XCircle size={18} /> Not quite. That&apos;s how we learn.</>}</b>
          <p>{q.explanation}</p>
          {q.shortcut && (
            <p className="lp-feedback-tip">
              <Zap size={14} /> {q.shortcut}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function SlideView({ slide, onChecked, footer }: { slide: Slide; onChecked: () => void; footer?: ReactNode }) {
  const [more, setMore] = useState(false);
  switch (slide.kind) {
    case "intro":
      return (
        <div className="lp-slide">
          <span className="lp-badge">👋 Let&apos;s start simple</span>
          <h2>{slide.title}</h2>
          <p className="lp-lead">{slide.lead}</p>
          {slide.analogy && (
            <div className="lp-analogy">
              <Lightbulb size={20} />
              <div>
                <b>Think of it like this</b>
                <p>{slide.analogy}</p>
              </div>
            </div>
          )}
          {slide.more.length > 0 &&
            (more ? (
              slide.more.map((p, i) => <p key={i} className="lp-more">{p}</p>)
            ) : (
              <button type="button" className="lp-readmore" onClick={() => setMore(true)}>
                Read a little more
              </button>
            ))}
          {footer}
        </div>
      );
    case "idea":
      return (
        <div className="lp-slide">
          <span className="lp-badge">{slide.badge}</span>
          <h2>{slide.title}</h2>
          <p className="lp-body">{slide.body}</p>
          {slide.why && (
            <p className="lp-why">
              <b>Why it works:</b> {slide.why}
            </p>
          )}
          {slide.example && (
            <div className="lp-example">
              <span>{slide.exampleLabel ?? "Example"}</span>
              <ExampleLines text={slide.example} />
            </div>
          )}
          {slide.diagram ? <Diagram spec={slide.diagram} /> : null}
          {footer}
        </div>
      );
    case "check":
      return (
        <div className="lp-slide">
          <Check q={slide.question} onAnswered={onChecked} />
        </div>
      );
    case "list":
      return (
        <div className="lp-slide">
          <span className="lp-badge">{slide.emoji}</span>
          <h2>{slide.title}</h2>
          <ul className="lp-list">
            {slide.items.map((it, i) => (
              <li key={i}>
                {it.title && <b>{it.title}</b>}
                <span>{it.text}</span>
              </li>
            ))}
          </ul>
          {footer}
        </div>
      );
    case "done":
      return (
        <div className="lp-slide lp-done">
          <div className="lp-done-emoji">🎉</div>
          <h2>{slide.title}</h2>
          <p className="lp-lead">{slide.body}</p>
          {footer}
        </div>
      );
  }
}

export function LessonPlayer({ slides, onFinish, finishLabel, extra }: { slides: Slide[]; onFinish: () => void; finishLabel: string; extra?: ReactNode }) {
  const [i, setI] = useState(0);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const slide = slides[i];
  const last = i === slides.length - 1;
  // A quick check must be answered before moving on (no penalty, just engagement).
  const blocked = slide.kind === "check" && !checked[i];

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight" && !blocked && !last) setI((n) => n + 1);
      if (e.key === "ArrowLeft") setI((n) => Math.max(0, n - 1));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [blocked, last]);

  return (
    <div className="lp">
      <div className="lp-progress">
        {slides.map((s, n) => (
          <button
            type="button"
            key={n}
            aria-label={`Card ${n + 1}`}
            className={`${n === i ? "now" : ""} ${n < i ? "seen" : ""} ${s.kind === "check" ? "quiz" : ""}`}
            onClick={() => (n <= i || !blocked ? setI(n) : undefined)}
          />
        ))}
        <span>
          {i + 1}/{slides.length}
        </span>
      </div>
      <div className="lp-stage" key={i}>
        <SlideView slide={slide} onChecked={() => setChecked((c) => ({ ...c, [i]: true }))} footer={slide.kind === "done" ? extra : undefined} />
      </div>
      <div className="lp-nav">
        <button type="button" className="pn-btn pn-btn-ghost" disabled={i === 0} onClick={() => setI(i - 1)}>
          <ArrowLeft size={15} /> Back
        </button>
        {last ? (
          <button type="button" className="pn-btn pn-btn-primary pn-btn-lg" onClick={onFinish}>
            {finishLabel} <ArrowRight size={16} />
          </button>
        ) : (
          <button type="button" className="pn-btn pn-btn-primary pn-btn-lg" disabled={blocked} onClick={() => setI(i + 1)}>
            {blocked ? "Pick an answer" : slide.kind === "check" ? "Continue" : "Got it"} <ArrowRight size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
