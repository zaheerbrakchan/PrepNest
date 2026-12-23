import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, RotateCcw, Star } from "lucide-react";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { submitAttempt, syncMock } from "@/lib/quiz";
import { MIN_AGGREGATE } from "@/lib/mock-plan";
import { AI_MOCK_KEEP_DAYS } from "@/lib/mock";
import { aiEnabled } from "@/lib/ai";
import { cheer, starsFor } from "@/lib/stats";
import { CelebrateOnLoad } from "@/components/celebrate";
import { diagramFor, diagramTypesFor, figureFor } from "@/lib/diagram";
import { AppShell } from "@/components/app-shell";
import { Ring } from "@/components/ring";
import { ReviewList } from "@/components/review-list";
export const instant = false;

const EXAM_PACE = 35; // seconds per question in the real prelims (~35 questions in 20 minutes)

export default async function AttemptReview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ fresh?: string }> }) {
  const { id } = await params;
  const { fresh } = await searchParams;
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const { rows } = await db.query("select * from prepnest.quiz_attempts where id=$1 and user_id=$2", [id, user.id]);
  let a = rows[0];
  if (!a) notFound();
  const isMock = a.kind !== "practice";
  if (a.status === "in_progress" && isMock) a = { ...a, ...(await syncMock(user.id, id)) };
  else if (a.status === "in_progress" && a.deadline_at) {
    const { rows: clock } = await db.query("select now()>$1::timestamptz as expired", [a.deadline_at]);
    if (clock[0].expired) a = await submitAttempt(user.id, id);
  }
  if (a.status === "in_progress") redirect(`/quiz/${id}`);
  const { rows: items } = await db.query(
    `select i.position,i.prompt,i.passage,i.options,i.correct_answer,i.user_answer,i.is_correct,i.explanation,i.solution_steps,i.shortcut,i.difficulty,i.source_type,i.time_spent_seconds,i.diagram,i.figure,i.marks::float marks,i.section,coalesce(c.slug,i.topic) topic_slug
     from prepnest.quiz_attempt_items i left join prepnest.questions q on q.id=i.question_id left join prepnest.chapters c on c.id=q.chapter_id
     where i.attempt_id=$1 order by i.position`,
    [id],
  );
  const total = items.length;
  const correct = a.correct_count || 0;
  const wrong = a.incorrect_count || 0;
  const skipped = a.unanswered_count || 0;
  const attempted = correct + wrong;
  const accuracy = Math.round(Number(a.accuracy || 0));
  const timeUsed = items.reduce((n, i) => n + (i.time_spent_seconds || 0), 0) || a.duration_seconds || 0;
  const perQ = attempted ? Math.round(timeUsed / Math.max(attempted, 1)) : 0;
  const msg = cheer(accuracy, attempted);
  const stars = starsFor(accuracy, attempted);
  // Did this very submit complete a topic? Then say congratulations with a pop-up.
  let completedTopic: { id: string; title: string } | null = null;
  if (fresh && !isMock && !a.settings?.review && a.chapter_ids?.length && a.submitted_at) {
    const { rows: done } = await db.query(
      `select c.id,c.title from prepnest.chapter_progress p join prepnest.chapters c on c.id=p.chapter_id
       where p.user_id=$1 and p.chapter_id=any($2::uuid[]) and p.completed_at>=$3::timestamptz - interval '15 seconds'
       order by p.completed_at desc limit 1`,
      [user.id, a.chapter_ids, a.submitted_at],
    );
    completedTopic = done[0] ?? null;
  }
  const byDiff = ["easy", "medium", "hard"].map((d) => {
    const list = items.filter((i) => i.difficulty === d);
    return { d, total: list.length, correct: list.filter((i) => i.is_correct).length };
  });
  const maxTime = Math.max(...items.map((i) => i.time_spent_seconds || 0), 1);
  const slowest = [...items].sort((x, y) => (y.time_spent_seconds || 0) - (x.time_spent_seconds || 0))[0];
  const tips: string[] = [];
  if (skipped > total / 3) tips.push("You skipped a lot. Revise the shortcuts for this topic so more questions feel doable.");
  if (wrong > correct && attempted) tips.push("More wrong than right: slow down a little and use the Learning pace until accuracy is above 70%.");
  if (accuracy >= 80 && perQ > EXAM_PACE) tips.push(`Accuracy is great! Now work on speed: you averaged ${perQ}s per question, and the exam needs about ${EXAM_PACE}s.`);
  if (accuracy >= 80 && perQ <= EXAM_PACE && attempted) tips.push("Accurate AND at exam pace. Try the hard questions or a mixed set next. 🔥");
  if (slowest && (slowest.time_spent_seconds || 0) > 90) tips.push(`Question ${slowest.position} took ${slowest.time_spent_seconds}s. In the exam, skip anything that takes over a minute and come back later.`);
  const chapterId = a.chapter_ids?.[0];
  // Marks per question differ in mocks (e.g. Reasoning 40 marks / 35 questions), so count marks, not questions.
  const penalty = Number(a.settings?.negative_fraction ?? a.settings?.negative_marking ?? 0);
  const maxMarks = Number(a.settings?.max_marks) || items.reduce((n, i) => n + (i.marks ?? 1), 0);
  const gained = items.filter((i) => i.is_correct).reduce((n, i) => n + (i.marks ?? 1), 0);
  const lost = items.filter((i) => i.user_answer && !i.is_correct).reduce((n, i) => n + (i.marks ?? 1) * penalty, 0);
  const sectionScores = (a.section_scores ?? []) as { key: string; name: string; total: number; correct: number; incorrect: number; unanswered: number; max: number; score: number }[];
  const pct = maxMarks ? (100 * Number(a.score || 0)) / maxMarks : 0;
  // Weakest topics in this mock, so the learner knows what to revise.
  let weakTopics: { slug: string; title: string; id: string | null; total: number; correct: number }[] = [];
  if (isMock && items.length) {
    const byTopic = new Map<string, { total: number; correct: number }>();
    for (const i of items) {
      if (!i.topic_slug) continue;
      const t = byTopic.get(i.topic_slug) ?? { total: 0, correct: 0 };
      t.total += 1;
      t.correct += i.is_correct ? 1 : 0;
      byTopic.set(i.topic_slug, t);
    }
    const { rows: chapters } = await db.query("select id,slug,title from prepnest.chapters where slug=any($1::text[])", [[...byTopic.keys()]]);
    weakTopics = [...byTopic.entries()]
      .map(([slug, t]) => {
        const c = chapters.find((x) => x.slug === slug);
        return { slug, title: c?.title ?? slug, id: c?.id ?? null, ...t };
      })
      .filter((t) => t.total >= 2 && t.correct / t.total < 0.6)
      .sort((x, y) => x.correct / x.total - y.correct / y.total || y.total - x.total)
      .slice(0, 5);
  }

  return (
    <AppShell user={user} active="history">
      <Link href="/history" className="pn-back">
        <ArrowLeft size={15} /> My results
      </Link>
      {completedTopic && (
        <CelebrateOnLoad title="Topic complete!" stars={3} action={{ href: `/chapters/${completedTopic.id}`, label: "Back to the topic" }}>
          <p>
            Congratulations, you&apos;ve finished every step of <b>{completedTopic.title}</b>. Well done!
          </p>
          <p>Come back to revise anytime. A quick practice now and then keeps it fresh.</p>
        </CelebrateOnLoad>
      )}
      <section className={`pn-result-hero ${accuracy >= 75 && attempted ? "great" : ""}`}>
        {fresh && accuracy >= 75 && attempted > 0 && (
          <div className="pn-confetti" aria-hidden="true">
            {Array.from({ length: 24 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 8) * 0.12}s` }} />)}
          </div>
        )}
        <Ring value={accuracy} size={120} stroke={11} color={accuracy >= 75 ? "var(--pn-green)" : accuracy >= 50 ? "var(--pn-amber)" : "var(--pn-coral)"} label={`${accuracy}%`} />
        <div>
          <p className="pn-kicker">{a.title}</p>
          <div className="pn-stars small" aria-label={`${stars} of 3 stars`}>
            {[0, 1, 2].map((i) => (
              <Star key={i} size={22} className={i < stars ? "on" : ""} style={{ animationDelay: `${0.2 + i * 0.15}s` }} />
            ))}
          </div>
          <h1>{msg.title}</h1>
          <p className="pn-sub">{msg.body}</p>
          <div className="pn-row">
            {isMock && (
              <Link href="/mocks" className="pn-btn pn-btn-primary">
                <RotateCcw size={15} /> Mock tests
              </Link>
            )}
            {chapterId && (
              <Link href={`/practice/${chapterId}`} className="pn-btn pn-btn-primary">
                <RotateCcw size={15} /> Practise again
              </Link>
            )}
            {chapterId && (
              <Link href={`/chapters/${chapterId}`} className="pn-btn pn-btn-ghost">
                Revise the lesson
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="pn-stat-grid five">
        <div className="pn-kpi"><small>Score</small><b>{Number(a.score || 0).toFixed(2)}</b><span>out of {Number(maxMarks.toFixed(2))}</span></div>
        <div className="pn-kpi good"><small>Correct</small><b>{correct}</b><span>+{Number(gained.toFixed(2))} marks</span></div>
        <div className="pn-kpi bad"><small>Wrong</small><b>{wrong}</b><span>{penalty ? `−${lost.toFixed(2)} marks` : "no negative"}</span></div>
        <div className="pn-kpi"><small>Skipped</small><b>{skipped}</b><span>0 marks</span></div>
        <div className="pn-kpi"><small>Avg time / question</small><b>{perQ}s</b><span>exam pace ≈ {EXAM_PACE}s</span></div>
      </section>

      {isMock && sectionScores.length > 0 && (
        <section className="pn-card">
          <div className="pn-card-head">
            <h2>Section-wise score</h2>
            <span className={`pn-verdict ${pct >= MIN_AGGREGATE.general ? "ok" : "low"}`}>
              {pct.toFixed(1)}% overall · {pct >= MIN_AGGREGATE.general ? "above" : "below"} the {MIN_AGGREGATE.general}% minimum
            </span>
          </div>
          <table className="pn-table pn-section-scores">
            <thead>
              <tr>
                <th>Section</th>
                <th>Score</th>
                <th></th>
                <th>Correct</th>
                <th>Wrong</th>
                <th>Skipped</th>
              </tr>
            </thead>
            <tbody>
              {sectionScores.map((s) => (
                <tr key={s.key}>
                  <td>{s.name}</td>
                  <td>
                    <b>{s.score.toFixed(2)}</b> / {s.max}
                  </td>
                  <td>
                    <span className="pn-bar">
                      <i style={{ width: `${Math.max(0, (100 * s.score) / (s.max || 1))}%` }} />
                    </span>
                  </td>
                  <td>{s.correct}</td>
                  <td>{s.incorrect}</td>
                  <td>{s.unanswered}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="pn-muted pn-small">
            In the real exam you must clear each section (IBPS sets those cut-offs every year) and score at least {MIN_AGGREGATE.general}% overall (
            {MIN_AGGREGATE.reserved}% for reserved categories).
          </p>
          {weakTopics.length > 0 && (
            <>
              <h3>Revise these topics</h3>
              <div className="pn-next-list">
                {weakTopics.map((t) =>
                  t.id ? (
                    <Link key={t.slug} href={`/chapters/${t.id}`} className="pn-next-item">
                      <span className="pn-next-num pn-focus-num">
                        {t.correct}/{t.total}
                      </span>
                      <span>
                        <b>{t.title}</b>
                      </span>
                    </Link>
                  ) : null,
                )}
              </div>
            </>
          )}
        </section>
      )}

      {a.kind === "ai_mock" && !items.length && (
        <p className="pn-note">The solutions of fresh mocks are kept for {AI_MOCK_KEEP_DAYS} days. Your score is still saved above.</p>
      )}

      <div className="pn-grid-2">
        <section className="pn-card">
          <h2>By difficulty</h2>
          {byDiff.filter((d) => d.total).map((d) => (
            <div key={d.d} className="pn-diff-row">
              <span className={`pn-tag diff-${d.d}`}>{d.d}</span>
              <span className="pn-bar"><i style={{ width: `${(100 * d.correct) / d.total}%` }} /></span>
              <b>{d.correct}/{d.total}</b>
            </div>
          ))}
          <h2 style={{ marginTop: 22 }}>Time on each question</h2>
          <div className="pn-timebars">
            {items.map((i) => (
              <span key={i.position} title={`Q${i.position}: ${i.time_spent_seconds || 0}s`} className={i.is_correct ? "ok" : i.user_answer ? "bad" : "skip"}>
                <i style={{ height: `${Math.max(6, (100 * (i.time_spent_seconds || 0)) / maxTime)}%` }} />
                <small>{i.position}</small>
              </span>
            ))}
          </div>
          <div className="pn-legend">
            <span><i className="answered" /> Correct</span>
            <span><i className="wrong" /> Wrong</span>
            <span><i /> Skipped</span>
          </div>
        </section>
        <section className="pn-card">
          <h2>What to do next</h2>
          <ul className="pn-tips">
            {(tips.length ? tips : ["Review every solution below, even the ones you got right. The shortcuts make you faster."]).map((t, i) => <li key={i}>{t}</li>)}
          </ul>
        </section>
      </div>

      <h2 className="pn-section-title">Solutions</h2>
      <ReviewList
        attemptId={id}
        items={items.map((i) => ({
          ...i,
          diagram: diagramFor(i.topic_slug, i.diagram),
          figure: figureFor(i.topic_slug, i.figure),
          canDraw: diagramTypesFor(i.topic_slug).length > 0,
        }))}
        aiEnabled={aiEnabled()}
      />
    </AppShell>
  );
}
