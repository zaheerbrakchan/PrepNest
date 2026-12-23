import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDown, ArrowRight, ArrowUp, BookOpen, Check, RotateCcw, Target } from "lucide-react";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { aiEnabled } from "@/lib/ai";
import { REVISION_AFTER_MOCKS, REVISION_WINDOW, weaknessReport, type WeakTopic } from "@/lib/revision";
import { AppShell } from "@/components/app-shell";
import { StartButton } from "@/components/start-button";
import { CoachPanel } from "@/components/coach-panel";
import { currentExam } from "@/lib/exam";
import { mistakes, reviewTopics } from "@/lib/review";
import { BookMarked, NotebookPen, Zap } from "lucide-react";
export const instant = false;

const MISTAKE_TEXT: Record<WeakTopic["mistake"], string> = {
  wrong: "You attempt these but often pick the wrong option. Re-learn the method and the shortcut, then practise slowly.",
  skipped: "You skip most of these. Start with easy questions to build confidence, then attempt more in the next mock.",
  slow: "You get there, but too slowly. Practise the shortcut until each question takes under a minute.",
};

export default async function RevisionPage() {
  const mocksHref = "/mocks";
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const exam = await currentExam();
  const [r, mistakeList, finished] = await Promise.all([weaknessReport(user.id, exam), mistakes(user.id, exam), reviewTopics(user.id, exam)]);
  const mistakeTopics = new Set(mistakeList.map((m) => m.chapter_id)).size;
  const weakest = [...r.sections].sort((a, b) => a.pct - b.pct)[0];
  const allPractised = r.weak.length > 0 && r.weak.every((w) => w.practisedSince.sets > 0);
  const testDone = (r.revisionTest?.sets ?? 0) > 0;

  return (
    <AppShell user={user} active="revision">
      <header className="pn-page-head">
        <div>
          <p className="pn-kicker">Revise anytime</p>
          <h1>Revision</h1>
          <p className="pn-sub">Keep what you have learned fresh. Use these whenever you like: nothing here is on a schedule.</p>
        </div>
      </header>

      <section className="pn-review-hub">
        <article className="pn-card pn-review-tile">
          <span className="pn-review-icon"><Zap size={20} /></span>
          <h2>Quick review</h2>
          <p className="pn-muted">10 questions mixed from topics you have practised, the ones you practised longest ago first.</p>
          {finished.length ? (
            <StartButton endpoint="/api/review/start" body={{ mode: "quick" }}>
              Start quick review <ArrowRight size={15} />
            </StartButton>
          ) : (
            <p className="pn-small pn-muted">Practise any topic and it shows up here.</p>
          )}
          <small className="pn-muted">{finished.length} practised topic{finished.length === 1 ? "" : "s"} to draw from</small>
        </article>
        <article className="pn-card pn-review-tile">
          <span className="pn-review-icon coral"><NotebookPen size={20} /></span>
          <h2>Mistake notebook</h2>
          <p className="pn-muted">Every question you got wrong is kept here. Answer it right once and it leaves the notebook.</p>
          <Link href="/revision/mistakes" className="pn-btn pn-btn-soft">
            {mistakeList.length ? `Open notebook (${mistakeList.length})` : "Open notebook"} <ArrowRight size={15} />
          </Link>
          <small className="pn-muted">{mistakeList.length ? `${mistakeList.length} to fix across ${mistakeTopics} topic${mistakeTopics === 1 ? "" : "s"}` : "Nothing to fix right now"}</small>
        </article>
        <article className="pn-card pn-review-tile">
          <span className="pn-review-icon mint"><BookMarked size={20} /></span>
          <h2>Formula &amp; trick book</h2>
          <p className="pn-muted">One page per topic: key ideas, shortcuts, traps and what to remember. Easy to print for the last week.</p>
          <Link href="/revision/notes" className="pn-btn pn-btn-soft">
            Open the book <ArrowRight size={15} />
          </Link>
          <small className="pn-muted">Every topic, ready to skim</small>
        </article>
      </section>

      <h2 className="pn-section-title">Your weak-topic plan from mocks</h2>

      {!r.ready ? (
        <section className="pn-card pn-lock-card">
          <Target size={28} />
          <div>
            <h2>
              Take {REVISION_AFTER_MOCKS} {exam} mock tests to get your plan ({r.mocksTaken}/{REVISION_AFTER_MOCKS})
            </h2>
            <p className="pn-muted">
              After {REVISION_AFTER_MOCKS} full mocks there&apos;s enough data to see where you really lose marks. Your plan then picks your 3–4 weakest
              topics for revision.
            </p>
            <div className="pn-bar pn-bar-lg">
              <i style={{ width: `${(100 * r.mocksTaken) / REVISION_AFTER_MOCKS}%` }} />
            </div>
            <Link href={mocksHref} className="pn-btn pn-btn-primary">
              Go to mock tests <ArrowRight size={15} />
            </Link>
          </div>
        </section>
      ) : (
        <>
          <section className="pn-card">
            <div className="pn-card-head">
              <h2>How your last {Math.min(r.mocks.length, REVISION_WINDOW)} mocks went</h2>
            </div>
            <div className="pn-mock-scores">
              {[...r.mocks].reverse().map((m) => (
                <Link key={m.id} href={`/history/${m.id}`} className="pn-mock-score">
                  <b>{m.score.toFixed(1)}</b>
                  <small>/ {m.max}</small>
                  <span>{m.title}</span>
                </Link>
              ))}
            </div>
            {r.sections.map((s) => (
              <div key={s.key} className="pn-diff-row">
                <span className="pn-section-name">{s.name}</span>
                <span className="pn-bar">
                  <i style={{ width: `${Math.max(0, s.pct)}%`, background: s.key === weakest?.key ? "var(--pn-coral)" : undefined }} />
                </span>
                <b>{s.pct}%</b>
              </div>
            ))}
            {weakest && <p className="pn-muted pn-small">Your weakest section is {weakest.name}. Most of your revision topics come from there.</p>}
          </section>

          {r.weak.length ? (
            <>
              <h2 className="pn-section-title">Step 1 · Revise your weak topics</h2>
              <div className="pn-weak-grid">
                {r.weak.map((w) => (
                  <article key={w.slug} className="pn-card pn-weak">
                    <div className="pn-weak-head">
                      <div>
                        <small className="pn-muted">{w.subject}</small>
                        <h3>{w.title}</h3>
                      </div>
                      <span className="pn-next-num pn-focus-num">{w.accuracy}%</span>
                    </div>
                    <p className="pn-small">
                      In your mocks: <b>{w.correct}</b> correct · <b>{w.wrong}</b> wrong · <b>{w.skipped}</b> skipped · ~{w.avgSeconds}s each
                    </p>
                    {w.trend && (
                      <p className={`pn-trend ${w.trend.latest > w.trend.earlier ? "up" : w.trend.latest < w.trend.earlier ? "down" : ""}`}>
                        {w.trend.latest > w.trend.earlier ? <ArrowUp size={14} /> : w.trend.latest < w.trend.earlier ? <ArrowDown size={14} /> : null}
                        Earlier {w.trend.earlier}% → latest mock {w.trend.latest}%
                      </p>
                    )}
                    <p className="pn-muted pn-small">{MISTAKE_TEXT[w.mistake]}</p>
                    <div className="pn-row-tight pn-wrap">
                      {w.chapterId && (
                        <Link href={`/chapters/${w.chapterId}`} className="pn-btn pn-btn-ghost">
                          <BookOpen size={14} /> Revise lesson
                        </Link>
                      )}
                      {w.chapterId && (
                        <StartButton endpoint="/api/revision/start" body={{ mode: "topic", chapterId: w.chapterId, exam }}>
                          Practise 10
                        </StartButton>
                      )}
                    </div>
                    {w.practisedSince.sets > 0 && (
                      <p className="pn-done-note">
                        <Check size={14} /> Practised {w.practisedSince.sets}× since your last mock · best {w.practisedSince.best}%
                      </p>
                    )}
                  </article>
                ))}
              </div>
              <p className="pn-muted pn-small">Practice sets here put the questions you got wrong before first.</p>

              <h2 className="pn-section-title">Step 2 · Redo your mistakes and take the revision test</h2>
              <section className="pn-card pn-steps-card">
                <div>
                  <h3>Redo your mock mistakes</h3>
                  <p className="pn-muted pn-small">The questions you got wrong or skipped in these topics, with full solutions afterwards.</p>
                  <StartButton endpoint="/api/revision/start" body={{ mode: "mistakes", exam }} className="pn-btn pn-btn-soft">
                    <RotateCcw size={15} /> Redo my mistakes
                  </StartButton>
                </div>
                <div>
                  <h3>Revision test {testDone && <Check size={16} className="pn-ok-icon" />}</h3>
                  <p className="pn-muted pn-small">
                    20 questions from all your weak topics, 12 minutes, exam marking.
                    {testDone ? ` Best so far: ${r.revisionTest?.best}%.` : allPractised ? " You've practised every topic, so you're ready." : ""}
                  </p>
                  <StartButton endpoint="/api/revision/start" body={{ mode: "test", exam }}>
                    Start revision test
                  </StartButton>
                </div>
              </section>

              <h2 className="pn-section-title">Step 3 · Check again in the next mock</h2>
              <section className="pn-card">
                <p className="pn-muted">
                  Take another full mock. Your plan updates by itself: topics you&apos;ve fixed drop off, and new weak spots show up.
                </p>
                <Link href={mocksHref} className="pn-btn pn-btn-primary">
                  Take the next mock <ArrowRight size={15} />
                </Link>
              </section>
            </>
          ) : (
            <section className="pn-card">
              <h2>No weak topics right now 🎉</h2>
              <p className="pn-muted">Every topic in your recent mocks is above 60%. Keep taking mocks to stay sharp and build speed.</p>
              <Link href={mocksHref} className="pn-btn pn-btn-primary">
                Take another mock <ArrowRight size={15} />
              </Link>
            </section>
          )}

          <CoachPanel aiEnabled={aiEnabled()} exam={exam} />
        </>
      )}
    </AppShell>
  );
}
