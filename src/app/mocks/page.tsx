import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Lock, PenLine, Sparkles } from "lucide-react";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { aiEnabled } from "@/lib/ai";
import { AI_MOCK_KEEP_DAYS, listMocks, mockUnlock } from "@/lib/mock";
import { DESCRIPTIVE, EXAMS, MIN_AGGREGATE } from "@/lib/mock-plan";
import { currentExam, examTitle } from "@/lib/exam";
import { AppShell } from "@/components/app-shell";
import { MockStart } from "@/components/mock-start";
export const instant = false;

export default async function MocksPage() {
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const exam = await currentExam();
  const MOCK_SECTIONS = EXAMS[exam].sections;
  const [lock, { mocks, aiMocks }, { rows: papers }] = await Promise.all([
    mockUnlock(user.id, user.role, exam),
    listMocks(user.id, exam),
    exam === "mains"
      ? db.query(
          `select t.mock_no,array_agg(t.id order by t.position) ids,sum(t.minutes)::int minutes,
             (select max(w.created_at) from prepnest.writing_attempts w where w.user_id=$1 and w.task_id=any(array_agg(t.id))) last_at
           from prepnest.writing_tasks t where t.mock_no is not null group by t.mock_no order by t.mock_no`,
          [user.id],
        )
      : Promise.resolve({ rows: [] as { mock_no: number; ids: string[]; minutes: number; last_at: string | null }[] }),
  ]);
  const totalMarks = MOCK_SECTIONS.reduce((n, s) => n + s.marks, 0);
  const totalQs = MOCK_SECTIONS.reduce((n, s) => n + s.questions, 0);
  const combined = EXAMS[exam].combinedMinutes;
  const examWord = exam === "ladakh" ? "Paper-I" : EXAMS[exam].name.toLowerCase();
  const totalMin = combined ?? MOCK_SECTIONS.reduce((n, s) => n + s.minutes, 0);

  return (
    <AppShell user={user} active="mocks">
      <header className="pn-page-head">
        <div>
          <p className="pn-kicker">{examTitle(exam).full}</p>
          <h1>Mock tests</h1>
          <p className="pn-sub">
            A full {examWord} paper exactly like the real exam: {totalQs} questions, {totalMarks} marks, {totalMin} minutes
            {exam === "mains" ? `, plus a ${DESCRIPTIVE.minutes}-minute descriptive paper` : ""}.
          </p>
        </div>
      </header>

      {!lock.unlocked ? (
        <section className="pn-card pn-lock-card">
          <Lock size={28} />
          <div>
            <h2>Finish the {examWord} syllabus to unlock these mock tests</h2>
            <p className="pn-muted">
              Mock tests check everything together, so they open once all topics are complete. You&apos;ve completed <b>{lock.done}</b> of{" "}
              <b>{lock.total}</b> topics.
            </p>
            <div className="pn-bar pn-bar-lg">
              <i style={{ width: `${lock.total ? (100 * lock.done) / lock.total : 0}%` }} />
            </div>
            <Link href="/subjects" className="pn-btn pn-btn-primary">
              Continue learning <ArrowRight size={15} />
            </Link>
          </div>
        </section>
      ) : (
        !lock.syllabusDone && <p className="pn-note">Admin preview: learners see these once they complete all {lock.total} topics.</p>
      )}

      <section className="pn-card">
        <h2>Exam pattern ({exam === "ladakh" ? "LSSSSB/2026/01, as reported" : "official notification"})</h2>
        <table className="pn-table">
          <thead>
            <tr>
              <th>Section</th>
              <th>Questions</th>
              <th>Marks</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {MOCK_SECTIONS.map((s) => (
              <tr key={s.key}>
                <td>{s.name}</td>
                <td>{s.questions}</td>
                <td>{s.marks}</td>
                <td>{combined ? "—" : `${s.minutes} min`}</td>
              </tr>
            ))}
            <tr className="pn-table-total">
              <td>{exam === "mains" ? "Objective total" : "Total"}</td>
              <td>{totalQs}</td>
              <td>{totalMarks}</td>
              <td>{totalMin} min</td>
            </tr>
            {exam === "mains" && (
              <tr>
                <td>Descriptive (Essay &amp; Comprehension)</td>
                <td>{DESCRIPTIVE.questions}</td>
                <td>{DESCRIPTIVE.marks}</td>
                <td>{DESCRIPTIVE.minutes} min</td>
              </tr>
            )}
          </tbody>
        </table>
        <ul className="pn-tips">
          {combined ? (
            <li>One timer of {combined} minutes for the whole paper. Move freely between the four sections with the tabs at the top. A steady pace is about 54 seconds a question.</li>
          ) : (
            <li>Each section has its own timer. When it ends you move to the next section and can&apos;t go back.</li>
          )}
          <li>A wrong answer loses ¼ of that question&apos;s marks. A blank answer loses nothing.</li>
          {exam === "ladakh" ? (
            <li>Qualifying marks: 35% for UR, 30% for EWS and 25% for other categories. For non-technical posts, merit is based on Paper-I marks.</li>
          ) : exam === "prelims" ? (
            <li>
              You must clear every section, and score at least {MIN_AGGREGATE.general}% overall ({MIN_AGGREGATE.reserved}% for reserved categories).
            </li>
          ) : (
            <li>You need a minimum score in each test and in the total to be shortlisted for the interview (3 candidates per vacancy).</li>
          )}
        </ul>
      </section>

      <h2 className="pn-section-title">Full {examWord} mock tests</h2>
      {mocks.length ? (
        <div className="pn-mock-grid">
          {mocks.map((m) => (
            <article key={m.id} className="pn-card pn-mock-card">
              <h3>{m.title}</h3>
              <p className="pn-muted pn-small">
                {m.attempts ? `Taken ${m.attempts} time${m.attempts > 1 ? "s" : ""} · best ${Number(m.best ?? 0).toFixed(2)} / ${totalMarks}` : "Not taken yet"}
              </p>
              {m.resume_id ? (
                <Link href={`/quiz/${m.resume_id}`} className="pn-btn pn-btn-primary">
                  Resume <ArrowRight size={15} />
                </Link>
              ) : (
                <MockStart mockId={m.id} label={m.attempts ? "Retake" : "Start mock"} disabled={!lock.unlocked} />
              )}
              {m.last_id && (
                <Link href={`/history/${m.last_id}`} className="pn-link">
                  Last result <ArrowRight size={14} />
                </Link>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="pn-muted">The mock papers are being prepared.</p>
      )}

      {exam === "mains" && papers.length > 0 && (
        <>
          <h2 className="pn-section-title">Descriptive papers</h2>
          <div className="pn-mock-grid">
            {papers.map((p) => (
              <article key={p.mock_no} className="pn-card pn-mock-card">
                <h3>
                  <PenLine size={16} /> Descriptive paper {p.mock_no}
                </h3>
                <p className="pn-muted pn-small">
                  Essay + comprehension · {p.minutes} minutes · {DESCRIPTIVE.marks} marks{p.last_at ? " · written before" : ""}
                </p>
                {lock.unlocked ? (
                  <Link href={`/write?tasks=${p.ids.join(",")}&minutes=${p.minutes}`} className="pn-btn pn-btn-primary">
                    {p.last_at ? "Write again" : "Start writing"} <ArrowRight size={15} />
                  </Link>
                ) : (
                  <span className="pn-muted pn-small">Opens with the mains mocks</span>
                )}
              </article>
            ))}
          </div>
        </>
      )}

      <section className="pn-card pn-ai-mock">
        <div className="pn-card-head">
          <h2>
            <Sparkles size={18} /> A fresh mock, made just for you
          </h2>
        </div>
        <p className="pn-muted">
          A brand-new paper covering the whole syllabus, written for you in real time. It isn&apos;t saved as a paper, and its solutions stay
          in your results for {AI_MOCK_KEEP_DAYS} days.
        </p>
        <MockStart ai exam={exam} label="Create a fresh mock" disabled={!lock.unlocked || !aiEnabled()} />
        {!aiEnabled() && <p className="pn-muted pn-small">Coming soon.</p>}
        {aiMocks.length > 0 && (
          <ul className="pn-attempts">
            {aiMocks.map((a) => (
              <li key={a.id}>
                <Link href={a.status === "in_progress" ? `/quiz/${a.id}` : `/history/${a.id}`}>
                  <span>{a.title}</span>
                  <b>{a.status === "in_progress" ? "Resume" : `${Number(a.score ?? 0).toFixed(2)} / ${totalMarks}`}</b>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AppShell>
  );
}
