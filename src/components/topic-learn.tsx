"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Eye, History, Rocket, Sparkles, XCircle, Zap } from "lucide-react";
import { PyqList, type Pyq, type PyqTask } from "@/components/pyq-list";
import type { Lesson } from "@/lib/content";
import type { TopicProgress } from "@/lib/topic-progress";
import { ExplainSimpler } from "@/components/explain-simpler";
import { LessonPlayer, type QuickCheck, type Slide } from "@/components/lesson-player";
import { Diagram } from "@/components/diagram";
import { Celebrate, Toast } from "@/components/celebrate";

type Example = {
  prompt: string;
  steps: string[];
  answer: string;
  shortcut?: string | null;
  difficulty?: string | null;
  diagram?: unknown;
  /** Choices shown before the solution; essay-type examples have none. */
  options?: { id: string; text: string }[] | null;
  correct_answer?: string | null;
};
type Props = {
  chapter: { id: string; title: string; tagline: string; minutes: number; importance: string | null; subject: string; color: string; track?: string; notesHref?: string | null; next?: { href: string; title: string } | null };
  lesson: Lesson;
  examples: Example[];
  canDraw: boolean;
  /** Descriptive topics practise with writing tasks instead of multiple-choice sets. */
  tasks?: { id: string; kind: string; prompt: string; word_limit: number; minutes: number; marks: number; best: number | null; tries: number }[];
  progress: TopicProgress;
  questionCount: number;
  unseenCount: number;
  attempts: { id: string; accuracy: number; when: string }[];
  aiEnabled: boolean;
  checks: QuickCheck[];
  /** Previous-year questions and writing tasks for this topic. */
  pyqs: Pyq[];
  pyqTasks: PyqTask[];
  /** Open on a step by key, e.g. ?step=pyq. */
  initialStep?: string;
};

const STEPS = [
  { key: "understand", label: "Understand", icon: BookOpen },
  { key: "shortcuts", label: "Shortcuts", icon: Zap },
  { key: "examples", label: "Solved examples", icon: Eye },
  { key: "practice", label: "Practice", icon: Rocket },
  { key: "pyq", label: "Previous years", icon: History },
];

function ExampleCard({ example, index, onSolved, footer }: { example: Example; index: number; onSolved: () => void; footer?: React.ReactNode }) {
  // The learner answers first (picks an option, or writes for essay-type examples); then the worked solution opens.
  const options = example.options ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const right = picked !== null && picked === example.correct_answer;
  function reveal() {
    setOpen(true);
    onSolved();
  }
  function pick(letter: string) {
    if (open) return;
    setPicked(letter);
    reveal();
  }
  return (
    <article className="pn-example">
      <header>
        <span className="pn-example-num">Example {index + 1}</span>
        {example.difficulty && <span className={`pn-tag diff-${example.difficulty}`}>{example.difficulty}</span>}
      </header>
      <p className="pn-example-q">{example.prompt}</p>
      {options.length ? (
        <>
          {!open && <p className="pn-muted pn-small">Pick your answer. The full solution opens once you choose.</p>}
          <div className="pn-pyq-options">
            {options.map((o) => {
              const state = !open ? "" : o.id === example.correct_answer ? "right" : o.id === picked ? "wrong" : "dim";
              return (
                <button type="button" key={o.id} className={`pn-pyq-opt ${state}`} disabled={open} onClick={() => pick(o.id)}>
                  <b>{o.id}</b> {o.text}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        !open && (
          <>
            <p className="pn-muted pn-small">Write your answer first, then compare it with the model answer.</p>
            <textarea className="pn-example-draft" rows={4} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Your answer…" />
          </>
        )
      )}
      {open ? (
        <div className="pn-example-solution">
          {options.length > 0 && (
            <p className={`pn-example-verdict ${picked === null ? "skip" : right ? "ok" : "no"}`}>
              {picked === null ? (
                <>The right answer is <b>{example.correct_answer}</b>. Here is how to get it.</>
              ) : right ? (
                <><CheckCircle2 size={18} /> Correct! Here is the full working.</>
              ) : (
                <><XCircle size={18} /> Not quite, no worries! You picked {picked}; the right answer is <b>{example.correct_answer}</b>. Here&apos;s how to get it:</>
              )}
            </p>
          )}
          {!options.length && draft.trim() && (
            <div className="pn-example-yours">
              <small>Your answer</small>
              <p>{draft}</p>
            </div>
          )}
          <h4 className="pn-example-how">How to solve it</h4>
          <ol className="pn-steps">
            {example.steps.map((s, i) => (
              <li key={i} className="pn-step-in" style={{ animationDelay: `${i * 70}ms` }}>{s}</li>
            ))}
          </ol>
          <div className="pn-answer-box">
            <CheckCircle2 size={18} /> <b>Answer:</b> {example.answer}
            {example.shortcut && (
              <div className="pn-shortcut">
                <Zap size={14} /> <b>Shortcut:</b> {example.shortcut}
              </div>
            )}
            {example.diagram ? <Diagram spec={example.diagram} /> : null}
          </div>
        </div>
      ) : (
        <div className="pn-row">
          {options.length ? (
            <button type="button" className="pn-link-btn" onClick={reveal}>
              I&apos;m stuck, show me the solution
            </button>
          ) : (
            <button type="button" className="pn-btn pn-btn-soft" onClick={reveal}>
              Show the model answer
            </button>
          )}
        </div>
      )}
      {footer}
    </article>
  );
}

function buildSlides(title: string, lesson: Lesson, checks: QuickCheck[]) {
  const understand: Slide[] = [];
  const shortcuts: Slide[] = [];
  if (lesson.what_is_it?.length) {
    understand.push({ kind: "intro", title: `What is ${title}?`, lead: lesson.what_is_it[0], more: lesson.what_is_it.slice(1), analogy: lesson.real_life });
  } else if (lesson.intro) {
    understand.push({ kind: "intro", title: `What is ${title}?`, lead: lesson.intro, more: [] });
    lesson.sections?.forEach((sec, i) => understand.push({ kind: "idea", badge: `Idea ${i + 1}`, title: sec.heading ?? "", body: [sec.body, ...(sec.items ?? [])].filter(Boolean).join(" ") }));
  }
  const concepts = lesson.key_concepts ?? [];
  concepts.forEach((k, i) => {
    understand.push({ kind: "idea", badge: `💡 Idea ${i + 1} of ${concepts.length}`, title: k.title, body: k.body, example: k.example, diagram: k.diagram });
    // A quick question after every two ideas keeps it practical.
    const check = checks[Math.floor(i / 2)];
    if (i % 2 === 1 && check) understand.push({ kind: "check", question: check });
  });
  understand.push({ kind: "done", title: "You've got the basics!", body: "Next up: the shortcuts that make you fast in the exam." });

  const sc = lesson.shortcuts ?? [];
  sc.forEach((t, i) => {
    shortcuts.push({ kind: "idea", badge: `⚡ Shortcut ${i + 1} of ${sc.length}`, title: t.title, body: t.trick, why: t.why, example: t.example, exampleLabel: "See it in action", diagram: t.diagram });
  });
  const extra = checks[Math.ceil(concepts.length / 2)];
  if (extra) shortcuts.push({ kind: "check", question: extra });
  if (lesson.question_patterns?.length)
    shortcuts.push({ kind: "list", emoji: "🎯 In the exam", title: "How this topic shows up", items: lesson.question_patterns.map((q) => ({ title: q.name, text: q.approach })) });
  if (lesson.remember?.length) shortcuts.push({ kind: "list", emoji: "📌 Cheat sheet", title: "Remember just these", items: lesson.remember.map((text) => ({ text })) });
  shortcuts.push({ kind: "done", title: "Shortcuts unlocked!", body: "Now watch a few questions being solved step by step." });
  return { understand, shortcuts };
}

export function TopicLearn({ chapter, lesson, examples, progress, questionCount, unseenCount, attempts, aiEnabled, checks, canDraw, tasks, pyqs, pyqTasks, initialStep }: Props) {
  const router = useRouter();
  // The "Previous years" step shows only where this topic has past-exam questions.
  const steps = pyqs.length + pyqTasks.length > 0 ? STEPS : STEPS.filter((s) => s.key !== "pyq");
  const [step, setStep] = useState(Math.max(0, steps.findIndex((s) => s.key === initialStep)));
  const [sections, setSections] = useState<string[]>(progress.done);
  const [done, setDone] = useState(progress.completed);
  const [solved, setSolved] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [party, setParty] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const required = progress.required;
  // Paper-I gives about 54 s a question; bank prelims about 35 s.
  // Seconds per question in the real paper: Ladakh Paper-I about 54, RBI Grade A Phase I about 48, bank prelims about 35.
  const perQuestion = chapter.track === "ladakh" ? 54 : chapter.track === "rbi" ? 48 : 35;
  const pace = perQuestion >= 50 ? [15, 12, 9] : perQuestion >= 45 ? [15, 12, 8] : [15, 10, 6];
  const left = steps.filter((s) => required.includes(s.key as never) && !sections.includes(s.key));
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState("");
  const [exampleIdx, setExampleIdx] = useState(0);
  const { understand: understandSlides, shortcuts: shortcutSlides } = buildSlides(chapter.title, lesson, checks);

  function go(i: number) {
    setStep(i);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /** Saves a finished section. The server completes the topic once every section is done. */
  async function finish(section: string) {
    if (sections.includes(section)) return;
    setSections((s) => [...s, section]);
    const response = await fetch("/api/progress", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chapter_id: chapter.id, section }),
    });
    if (!response.ok) return;
    const result = (await response.json()) as TopicProgress;
    setSections(result.done);
    if (result.completed && !done) {
      setDone(true);
      setParty(true);
      router.refresh();
    } else if (!result.completed) {
      const label = steps.find((s) => s.key === section)?.label ?? "Step";
      setToast(`⭐ ${label} done! ${result.done.length} of ${result.required.length} steps finished. Nice work.`);
    }
  }

  function exampleSolved(i: number) {
    const next = solved.includes(i) ? solved : [...solved, i];
    setSolved(next);
    if (next.length >= examples.length) void finish("examples");
  }

  async function quickStart(minutes: number, label: string) {
    setBusy(true);
    const response = await fetch("/api/quiz/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chapter_ids: [chapter.id],
        settings: { title: `${chapter.title} · ${label}`, question_count: 10, time_limit_minutes: minutes, difficulty: "mixed", source_type: "mixed", negative_marking: 0.25 },
      }),
    });
    const result = await response.json();
    setBusy(false);
    if (response.ok) router.push(`/quiz/${result.id}`);
    else setAiMsg(result.error || "Couldn't start practice");
  }

  async function generateMore() {
    setAiBusy(true);
    setAiMsg("");
    try {
      const response = await fetch("/api/ai/practice", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chapterId: chapter.id, count: 10, difficulty: "mixed" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Couldn't generate questions");
      router.push(`/quiz/${result.id}`);
      return;
    } catch (e) {
      setAiMsg(e instanceof Error ? e.message : "Couldn't generate questions");
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div className="pn-topic-page">
      <Celebrate
        open={party}
        onClose={() => setParty(false)}
        title="Topic complete!"
        action={chapter.next ? { href: chapter.next.href, label: "Next topic →" } : undefined}
      >
        <p>
          Congratulations, you&apos;ve finished <b>{chapter.title}</b>. That&apos;s real progress.
        </p>
        <p>{chapter.next ? <>Up next: <b>{chapter.next.title}</b>. Or come back here to revise anytime.</> : "Every topic in this subject is done. Brilliant work!"}</p>
      </Celebrate>
      <Toast message={toast} onDone={clearToast} />
      <header className={`pn-topic-hero tone-${chapter.color}`}>
        <p className="pn-kicker">{chapter.subject}</p>
        <h1>{chapter.title}</h1>
        <p className="pn-sub">{chapter.tagline}</p>
        <div className="pn-topic-tags">
          <span className="pn-tag">⏱ {chapter.minutes} min</span>
          <span className="pn-tag">{tasks?.length ? `${tasks.length} writing tasks` : `${questionCount} practice questions`}</span>
          {pyqs.length + pyqTasks.length > 0 && <span className="pn-tag pyq">{pyqs.length + pyqTasks.length} from past exams</span>}
          {done && <span className="pn-tag best">✓ Completed</span>}
          {chapter.notesHref && (
            <Link href={chapter.notesHref} className="pn-tag pn-tag-link">
              📌 Revision card
            </Link>
          )}
        </div>
      </header>

      <nav className="pn-stepper">
        {steps.map((s, i) => {
          const ticked = sections.includes(s.key);
          return (
            <button type="button" key={s.key} className={`${i === step ? "active" : ""} ${ticked ? "past" : ""}`} onClick={() => go(i)} title={ticked ? "Done" : "Not done yet"}>
              <span>{ticked ? <CheckCircle2 size={16} /> : <s.icon size={16} />}</span>
              {s.label}
            </button>
          );
        })}
      </nav>

      {step === 0 && (
        <section className="pn-learn">
          <LessonPlayer key="understand" slides={understandSlides} onFinish={() => { void finish("understand"); go(1); }} finishLabel="Next: Shortcuts" />
          <ExplainSimpler target={{ kind: "topic", chapterId: chapter.id, section: "understand" }} aiEnabled={aiEnabled} canDraw={canDraw} label="Still confusing? Ask the tutor" />
        </section>
      )}

      {step === 1 && (
        <section className="pn-learn">
          <LessonPlayer key="shortcuts" slides={shortcutSlides} onFinish={() => { void finish("shortcuts"); go(2); }} finishLabel="Next: Solved examples" />
          <ExplainSimpler target={{ kind: "topic", chapterId: chapter.id, section: "shortcuts" }} aiEnabled={aiEnabled} canDraw={canDraw} label="Explain a shortcut more simply" />
        </section>
      )}

      {step === 2 && (
        <section className="pn-learn">
          {examples.length > 0 ? (
            <>
              <div className="pn-tabs">
                {examples.map((e, i) => (
                  <button type="button" key={i} className={exampleIdx === i ? "on" : ""} onClick={() => setExampleIdx(i)}>
                    {solved.includes(i) && <CheckCircle2 size={14} />} Example {i + 1}
                  </button>
                ))}
              </div>
              <ExampleCard
                key={exampleIdx}
                example={examples[exampleIdx]}
                index={exampleIdx}
                onSolved={() => exampleSolved(exampleIdx)}
                footer={
                  <footer className="pn-example-foot">
                    <span className="pn-muted pn-small">
                      {sections.includes("examples") ? "✓ All examples worked through" : `${solved.length} of ${examples.length} tried · answer each one to finish this step`}
                    </span>
                    <span className="pn-example-nav">
                      {exampleIdx > 0 && (
                        <button type="button" className="pn-btn pn-btn-ghost" onClick={() => setExampleIdx(exampleIdx - 1)}>
                          <ArrowLeft size={15} /> Previous
                        </button>
                      )}
                      {exampleIdx < examples.length - 1 && (
                        <button type="button" className={`pn-btn ${solved.includes(exampleIdx) ? "pn-btn-primary" : "pn-btn-soft"}`} onClick={() => setExampleIdx(exampleIdx + 1)}>
                          Next example <ArrowRight size={15} />
                        </button>
                      )}
                    </span>
                  </footer>
                }
              />
            </>
          ) : (
            <p className="pn-muted">Solved examples for this topic are coming soon.</p>
          )}
          {!!lesson.common_mistakes?.length && (
            <details className="pn-fold warn">
              <summary>
                <AlertTriangle size={16} /> {lesson.common_mistakes.length} common mistakes to avoid
              </summary>
              <ul>{lesson.common_mistakes.map((m, i) => <li key={i}>{m}</li>)}</ul>
            </details>
          )}
          {!!lesson.speed_tips?.length && (
            <details className="pn-fold tip">
              <summary>
                <Zap size={16} /> Speed tips for the exam
              </summary>
              <ul>{lesson.speed_tips.map((m, i) => <li key={i}>{m}</li>)}</ul>
            </details>
          )}
        </section>
      )}

      {step === 3 && tasks?.length ? (
        <section className="pn-learn">
          <div className="pn-card pn-practice-hub">
            <h2>Practise writing ✍️</h2>
            <p className="pn-muted">
              Pick a task, write within the time and word limit, then compare with the model answer.
              {aiEnabled ? " Your answer is marked, with tips to improve it." : " (Marking switches on soon.)"}
            </p>
            <div className="pn-task-list">
              {tasks.map((t, i) => (
                <Link key={t.id} href={`/write?tasks=${t.id}&minutes=${t.minutes}`} className="pn-task">
                  <span className="pn-next-num">{i + 1}</span>
                  <span>
                    <b>{t.prompt.length > 140 ? `${t.prompt.slice(0, 140)}…` : t.prompt}</b>
                    <small>
                      {t.kind === "comprehension" ? "Comprehension" : t.kind === "letter" ? "Letter" : t.kind === "precis" ? "Précis" : "Essay"} · {t.word_limit} words · {t.minutes} min · {t.marks} marks
                      {t.tries ? ` · written ${t.tries}×${t.best !== null ? `, best ${t.best}/${t.marks}` : ""}` : ""}
                    </small>
                  </span>
                  <ArrowRight size={16} />
                </Link>
              ))}
            </div>
          </div>
          <TopicStatus done={done} left={left} />
        </section>
      ) : null}

      {step === 3 && !tasks?.length && (
        <section className="pn-learn">
          <div className="pn-card pn-practice-hub">
            <h2>Ready to practise? 🚀</h2>
            <p className="pn-muted">
              Start slow to build accuracy, then shorten the timer to build speed. In the real exam you get about {perQuestion} seconds per question.
            </p>
            <div className="pn-modes">
              <button type="button" disabled={busy} className="pn-mode" onClick={() => void quickStart(15, "Learning pace")}>
                <span>🐢</span>
                <b>Learning pace</b>
                <small>10 questions · 15 min</small>
              </button>
              <button type="button" disabled={busy} className="pn-mode" onClick={() => void quickStart(pace[1], "Speed builder")}>
                <span>🏃</span>
                <b>Speed builder</b>
                <small>10 questions · {pace[1]} min</small>
              </button>
              <button type="button" disabled={busy} className="pn-mode hot" onClick={() => void quickStart(pace[2], "Exam pace")}>
                <span>⚡</span>
                <b>Exam pace</b>
                <small>10 questions · {pace[2]} min</small>
              </button>
            </div>
            <Link href={`/practice/${chapter.id}`} className="pn-link">
              Custom set: choose count, time, difficulty <ArrowRight size={14} />
            </Link>
            {aiMsg && <p className="pn-note">{aiMsg}</p>}
            {unseenCount < 5 && (
              <div className="pn-callout pn-callout-col">
                <b>{unseenCount === 0 ? "🎉 You've seen every question in this topic!" : `Only ${unseenCount} new question${unseenCount === 1 ? "" : "s"} left in this topic.`}</b>
                <p className="pn-muted">
                  {aiEnabled
                    ? "Practise with 10 fresh questions written just for you (for this practice only, not saved)."
                    : "You can still practise again (questions repeat). Fresh questions switches on soon."}
                </p>
                {aiEnabled && (
                  <button type="button" className="pn-btn pn-btn-primary" disabled={aiBusy} onClick={() => void generateMore()}>
                    <Sparkles size={15} /> {aiBusy ? "Writing your questions… (about 30s)" : "Practise 10 fresh questions"}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="pn-grid-2">
            <div className="pn-card">
              <h3>Want more questions?</h3>
              <p className="pn-muted">
                {questionCount} questions in this topic, {unseenCount} not tried yet. Want new ones? Get 10 fresh questions made just for you. They&apos;re for this practice only and aren&apos;t saved.
              </p>
              <button type="button" className="pn-btn pn-btn-soft" disabled={aiBusy || !aiEnabled} onClick={() => void generateMore()}>
                <Sparkles size={15} /> {aiBusy ? "Writing your questions… (about 30s)" : "Practise 10 fresh questions"}
              </button>
              {!aiEnabled && <p className="pn-muted pn-small">Coming soon.</p>}
            </div>
            <div className="pn-card">
              <h3>Your attempts</h3>
              {attempts.length ? (
                <ul className="pn-attempts">
                  {attempts.map((a) => (
                    <li key={a.id}>
                      <Link href={`/history/${a.id}`}>
                        {a.when} <b>{Math.round(a.accuracy)}%</b>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="pn-muted">No attempts yet. Your first one is the hardest. Go for it!</p>
              )}
            </div>
          </div>

          <TopicStatus done={done} left={left} />
        </section>
      )}

      {step === 4 && (
        <section className="pn-learn">
          <PyqList chapterId={chapter.id} chapterTitle={chapter.title} questions={pyqs} tasks={pyqTasks} onAllAnswered={() => void finish("pyq")} />
          <TopicStatus done={done} left={left} />
        </section>
      )}

      {step >= 2 && (
      <div className="pn-step-nav">
        <button type="button" className="pn-btn pn-btn-ghost" disabled={step === 0} onClick={() => go(step - 1)}>
          <ArrowLeft size={15} /> Back
        </button>
        {step < steps.length - 1 && (
          <button type="button" className="pn-btn pn-btn-primary pn-btn-lg" onClick={() => go(step + 1)}>
            Next: {steps[step + 1].label} <ArrowRight size={15} />
          </button>
        )}
      </div>
      )}
    </div>
  );
}

/** Where the learner stands on this topic: completed, or which sections are still to do. */
function TopicStatus({ done, left }: { done: boolean; left: { key: string; label: string }[] }) {
  return (
    <div className={`pn-complete ${done ? "is-done" : ""}`}>
      {done ? (
        <>
          <CheckCircle2 size={22} /> <span>Topic completed, well done! 🌟 Come back to revise anytime; a quick practice now and then keeps it fresh.</span>
        </>
      ) : (
        <span>
          {left.length
            ? <>To complete this topic, finish: <b>{left.map((l) => l.label).join(", ")}</b>. It completes by itself when every step is done.</>
            : "All steps done. Saving…"}
        </span>
      )}
    </div>
  );
}
