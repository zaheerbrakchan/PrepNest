import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BookOpen, CheckCircle2, Clock3, FileCheck2, Flame, Lock, PlayCircle, RotateCcw, Target, Trophy } from "lucide-react";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { leaderboard, userOverview } from "@/lib/stats";
import { mockUnlock } from "@/lib/mock";
import { currentExam, examTitle } from "@/lib/exam";
import { REVISION_AFTER_MOCKS, weaknessReport } from "@/lib/revision";
import { EXAMS } from "@/lib/mock-plan";
import { mistakes, reviewTopics } from "@/lib/review";
import { AppShell } from "@/components/app-shell";
import { Ring } from "@/components/ring";
import { ExamSprint } from "@/components/exam-sprint";
import { StudyPlanCard } from "@/components/study-plan-card";
export const instant = false;

function greeting() {
  const h = Number(new Date().toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ planDay?: string | string[] }> }) {
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const requestedPlanDay = (await searchParams).planDay;
  const planDayValue = Array.isArray(requestedPlanDay) ? requestedPlanDay[0] : requestedPlanDay;
  const selectedPlanDay = planDayValue && /^\d+$/.test(planDayValue) ? Number(planDayValue) : undefined;
  const isAdmin = user.role === "admin";
  const exam = await currentExam();
  const [o, board, lock, rev, mistakeList, finished] = await Promise.all([
    userOverview(user.id, exam),
    isAdmin ? leaderboard("week") : Promise.resolve([]),
    mockUnlock(user.id, user.role, exam),
    weaknessReport(user.id, exam),
    mistakes(user.id, exam),
    reviewTopics(user.id, exam),
  ]);
  const paper = EXAMS[exam].sections;
  const examWord = EXAMS[exam].word;
  const first = (user.display_name || "there").split(" ")[0];
  const overall = o.totalTopics ? Math.round((100 * o.completedTopics) / o.totalTopics) : 0;
  const next = o.nextTopics[0];
  const earned = o.badges.filter((b) => b.earned).length;

  const questionsSolved = o.totals.correct + o.totals.incorrect;
  const totalQs = paper.reduce((n, x) => n + x.questions, 0);
  const totalMin = EXAMS[exam].combinedMinutes ?? paper.reduce((n, x) => n + x.minutes, 0);
  const activeDays = o.last14.filter((d) => d.active).length;
  // Where the learner is on the road: learn every topic → take mocks → revise weak topics.
  const stage = !lock.syllabusDone ? 0 : rev.ready ? 2 : 1;
  const journey = [
    { icon: BookOpen, title: "Learn every topic", detail: `${o.completedTopics}/${o.totalTopics} topics done`, href: "/subjects" },
    { icon: FileCheck2, title: "Take full mock tests", detail: lock.syllabusDone || lock.open ? `${rev.mocksTaken} taken` : "Opens after the syllabus", href: "/mocks" },
    { icon: RotateCcw, title: "Revise weak topics", detail: rev.ready ? `${rev.weak.length} topics to fix` : `After ${REVISION_AFTER_MOCKS} mocks`, href: "/revision" },
  ];
  const nextBadge = o.badges.find((b) => !b.earned);

  return (
    <AppShell user={user} active="home">
      <header className="pn-page-head">
        <div>
          <p className="pn-kicker">{examTitle(exam).full}</p>
          <h1>
            {greeting()}, {first} 👋
          </h1>
          <p className="pn-sub">{o.streak > 0 ? `You're on a ${o.streak}-day streak 🔥 Nice going!` : "Pick up wherever you left off. Everything you do is saved."}</p>
        </div>
      </header>

      <section className="pn-stat-grid four">
        <div className="pn-stat">
          <Ring value={overall} size={64} stroke={7} color="var(--pn-primary)" />
          <div>
            <small>Syllabus covered</small>
            <b>
              {o.completedTopics}/{o.totalTopics} topics
            </b>
          </div>
        </div>
        <div className="pn-stat">
          <span className="pn-stat-icon orange"><Flame size={22} /></span>
          <div>
            <small>Day streak</small>
            <b>{o.streak} {o.streak === 1 ? "day" : "days"}</b>
          </div>
        </div>
        <div className="pn-stat">
          <span className="pn-stat-icon green"><Target size={22} /></span>
          <div>
            <small>Accuracy</small>
            <b>{questionsSolved ? `${o.accuracy}%` : "—"}</b>
          </div>
        </div>
        <div className="pn-stat">
          <span className="pn-stat-icon violet"><Trophy size={22} /></span>
          <div>
            <small>Questions solved</small>
            <b>{questionsSolved}</b>
          </div>
        </div>
      </section>

      <div className="pn-dash">
        {/* Main column: what to do now */}
        <div className="pn-dash-col">
          <StudyPlanCard userId={user.id} exam={exam} selectedDay={selectedPlanDay} />
          <ExamSprint userId={user.id} exam={exam} />
          <section className="pn-continue">
            {next ? (
              <>
                <div>
                  <p className="pn-continue-kicker">{next.status === "in_progress" ? "Pick up where you left off" : "Your next topic"}</p>
                  <h2>{next.title}</h2>
                  <p className="pn-continue-meta">
                    <span>{next.subject_name}</span>
                    {next.minutes ? (
                      <span>
                        <Clock3 size={14} /> about {next.minutes} min
                      </span>
                    ) : null}
                    <span>Lesson → shortcuts → examples → practice</span>
                  </p>
                </div>
                <Link href={`/chapters/${next.id}`} className="pn-btn pn-continue-btn">
                  <PlayCircle size={18} /> {next.status === "in_progress" ? "Continue" : "Start"}
                </Link>
              </>
            ) : (
              <>
                <div>
                  <p className="pn-continue-kicker">Syllabus complete 🏆</p>
                  <h2>Every {examWord} topic is done</h2>
                  <p className="pn-continue-meta">
                    <span>Now take full mock tests and fix your weak topics.</span>
                  </p>
                </div>
                <Link href="/mocks" className="pn-btn pn-continue-btn">
                  <FileCheck2 size={18} /> Mock tests
                </Link>
              </>
            )}
          </section>

          <section className="pn-card">
            <div className="pn-card-head">
              <h2>Your subjects</h2>
              <Link href="/subjects" className="pn-link">
                All topics <ArrowRight size={14} />
              </Link>
            </div>
            <div className="pn-subject-progress">
              {o.subjects.map((s) => {
                const pct = s.topics ? Math.round((100 * s.completed) / s.topics) : 0;
                return (
                  <Link href={`/subjects/${s.slug}`} key={s.id} className={`pn-subject-row tone-${s.color}`}>
                    <span className="pn-subject-dot">{s.name.slice(0, 1)}</span>
                    <span className="pn-subject-body">
                      <b>{s.name}</b>
                      <span className="pn-bar"><i style={{ width: `${pct}%` }} /></span>
                    </span>
                    <span className="pn-subject-count">
                      {s.completed}/{s.topics}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>

          {o.nextTopics.length > 1 && (
            <section className="pn-card">
              <div className="pn-card-head">
                <h2>Coming up after that</h2>
              </div>
              <div className="pn-next-list">
                {o.nextTopics.slice(1).map((t, i) => (
                  <Link key={t.id} href={`/chapters/${t.id}`} className="pn-next-item">
                    <span className="pn-next-num">{i + 2}</span>
                    <span>
                      <b>{t.title}</b>
                      <small>{t.subject_name}</small>
                    </span>
                    <ArrowRight size={16} />
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="pn-card">
            <div className="pn-card-head">
              <h2>Recent practice</h2>
              <Link href="/history" className="pn-link">
                All results <ArrowRight size={14} />
              </Link>
            </div>
            <div className="pn-recent">
              {o.recent.map((a) => (
                <Link key={a.id} href={a.status === "in_progress" ? `/quiz/${a.id}` : `/history/${a.id}`} className="pn-recent-row">
                  {a.status === "in_progress" ? <PlayCircle size={18} className="pn-c-primary" /> : <CheckCircle2 size={18} className="pn-c-green" />}
                  <span>
                    <b>{a.title}</b>
                    <small>{new Date(a.started_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small>
                  </span>
                  <span className="pn-pill">{a.status === "in_progress" ? "Resume" : `${Math.round(Number(a.accuracy || 0))}%`}</span>
                </Link>
              ))}
              {!o.recent.length && (
                <div className="pn-empty-note">
                  <b>No practice yet</b>
                  <span>Open a topic, read the short lesson, then try a 10-question set. Your scores will show up here.</span>
                </div>
              )}
            </div>
          </section>
          <section className="pn-card">
            <div className="pn-card-head">
              <h2>Badges</h2>
              <span className="pn-muted pn-small">
                {earned}/{o.badges.length} earned
              </span>
            </div>
            {nextBadge && (
              <p className="pn-next-badge">
                Next: <b>{nextBadge.icon} {nextBadge.label}</b> — {nextBadge.detail.toLowerCase()}
              </p>
            )}
            <div className="pn-badges pn-badges-row">
              {o.badges.map((b) => (
                <div key={b.id} className={`pn-badge ${b.earned ? "earned" : ""}`} title={`${b.label}: ${b.detail}`}>
                  <span>{b.icon}</span>
                  <b>{b.label}</b>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Side column: progress and motivation */}
        <div className="pn-dash-col pn-dash-side">
          <section className="pn-card">
            <div className="pn-card-head">
              <h2>Your {examWord} journey</h2>
            </div>
            <ol className="pn-journey">
              {journey.map((j, i) => (
                <li key={j.title} className={i < stage ? "done" : i === stage ? "now" : ""}>
                  <span className="pn-journey-dot">{i < stage ? <CheckCircle2 size={16} /> : <j.icon size={16} />}</span>
                  <Link href={j.href}>
                    <b>{j.title}</b>
                    <small>{j.detail}</small>
                  </Link>
                </li>
              ))}
            </ol>
          </section>

          <section className="pn-card">
            <div className="pn-card-head">
              <h2>Mock tests</h2>
              {lock.syllabusDone || lock.open ? <span className="pn-pill pn-pill-green">Open</span> : <span className="pn-pill"><Lock size={12} /> Locked</span>}
            </div>
            <div className="pn-paper-chips">
              <span><b>{paper.length}</b> sections</span>
              <span><b>{totalQs}</b> questions</span>
              <span><b>{totalMin}</b> min</span>
              {EXAMS[exam].paper2 && <span><b>+{EXAMS[exam].paper2!.minutes}</b> min writing</span>}
            </div>
            {lock.syllabusDone || lock.open ? (
              <p className="pn-muted pn-small">
                {lock.syllabusDone ? "You've finished the syllabus. Take a full mock like the real exam." : "The mock tests are open for you now. One paper a day, then read the solutions of what you missed."}
              </p>
            ) : (
              <>
                <div className="pn-unlock">
                  <span className="pn-bar"><i style={{ width: `${lock.total ? (100 * lock.done) / lock.total : 0}%` }} /></span>
                  <small>
                    {lock.done}/{lock.total} topics
                  </small>
                </div>
                <p className="pn-muted pn-small">
                  Opens when you finish all {examWord} topics.{isAdmin ? " As admin you can open them anyway, to check them." : ""}
                </p>
              </>
            )}
            <div className="pn-link-row">
              <Link href="/mocks" className="pn-link">
                {lock.unlocked ? "Go to mock tests" : "See the exam pattern"} <ArrowRight size={14} />
              </Link>
              {rev.ready && (
                <Link href="/revision" className="pn-link">
                  Revision plan <ArrowRight size={14} />
                </Link>
              )}
            </div>
          </section>

          <section className="pn-card">
            <div className="pn-card-head">
              <h2>Focus areas 🎯</h2>
            </div>
            {o.focusAreas.length ? (
              <>
                <p className="pn-muted pn-small">Accuracy below 70%. Revise the lesson, then practise again.</p>
                <div className="pn-next-list">
                  {o.focusAreas.map((t) => (
                    <Link key={t.id} href={`/chapters/${t.id}`} className="pn-next-item">
                      <span className="pn-next-num pn-focus-num">{t.accuracy}%</span>
                      <span>
                        <b>{t.title}</b>
                        <small>
                          {t.subject_name} · {t.attempted} answered
                        </small>
                      </span>
                      <ArrowRight size={16} />
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              <div className="pn-empty-note">
                <b>{questionsSolved ? "No weak spots yet 💪" : "Nothing to show yet"}</b>
                <span>
                  {questionsSolved
                    ? "Every topic you've practised is above 70%. Keep going."
                    : "Once you've practised a few sets, the topics where you lose marks show up here."}
                </span>
              </div>
            )}
          </section>

          <section className="pn-card">
            <div className="pn-card-head">
              <h2>Revise anytime</h2>
            </div>
            <div className="pn-revise-links">
              <Link href="/revision/mistakes">
                <b>{mistakeList.length}</b>
                <span>mistake{mistakeList.length === 1 ? "" : "s"} to fix</span>
              </Link>
              <Link href="/revision">
                <b>{finished.length}</b>
                <span>topic{finished.length === 1 ? "" : "s"} ready for quick review</span>
              </Link>
              <Link href="/revision/notes">
                <b>📌</b>
                <span>Formula &amp; trick book</span>
              </Link>
            </div>
          </section>

          <section className="pn-card">
            <div className="pn-card-head">
              <h2>Last 14 days</h2>
              <span className="pn-muted pn-small">{activeDays} active</span>
            </div>
            <div className="pn-heat">
              {o.last14.map((d) => (
                <span key={d.key} className={d.active ? "on" : ""} title={d.key}>
                  <i />
                  <small>{d.label}</small>
                </span>
              ))}
            </div>
          </section>


          {isAdmin && (
            <section className="pn-card">
              <div className="pn-card-head">
                <h2>Learners · this week</h2>
                <Link href="/leaderboard" className="pn-link">
                  All <ArrowRight size={14} />
                </Link>
              </div>
              <ol className="pn-mini-board">
                {board.slice(0, 4).map((r, i) => (
                  <li key={r.id} className={r.id === user.id ? "me" : ""}>
                    <span className="pn-medal">{["🥇", "🥈", "🥉"][i] ?? i + 1}</span>
                    <b>{r.display_name}</b>
                    <span>{r.points} pts</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
    </AppShell>
  );
}
