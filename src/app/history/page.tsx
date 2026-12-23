import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, PlayCircle } from "lucide-react";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { AppShell } from "@/components/app-shell";
import { attemptExamSql, currentExam, examTitle } from "@/lib/exam";
export const instant = false;

export default async function HistoryPage() {
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const exam = await currentExam();
  const { rows: attempts } = await db.query(
    `select id,title,status,started_at,score,accuracy,correct_count,incorrect_count,unanswered_count,settings from prepnest.quiz_attempts a
     where a.user_id=$1 and ${attemptExamSql("a")}=$2 order by started_at desc limit 100`,
    [user.id, exam],
  );
  return (
    <AppShell user={user} active="history">
      <header className="pn-page-head">
        <div>
          <p className="pn-kicker">Your journey · {examTitle(exam).full}</p>
          <h1>My results</h1>
          <p className="pn-sub">Every practice set you&apos;ve taken, with full solutions saved.</p>
        </div>
      </header>
      <div className="pn-card pn-table-card">
        {attempts.map((a) => {
          const acc = Math.round(Number(a.accuracy || 0));
          return (
            <Link className="pn-result-row" key={a.id} href={a.status === "in_progress" ? `/quiz/${a.id}` : `/history/${a.id}`}>
              <span className={`pn-score-dot ${a.status === "in_progress" ? "live" : acc >= 75 ? "good" : acc >= 50 ? "mid" : "low"}`}>
                {a.status === "in_progress" ? <PlayCircle size={18} /> : `${acc}%`}
              </span>
              <span className="pn-result-main">
                <b>{a.title}</b>
                <small>
                  {new Date(a.started_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {a.settings?.time_limit_minutes ?? "?"} min
                </small>
              </span>
              {a.status === "in_progress" ? (
                <span className="pn-pill">Resume</span>
              ) : (
                <span className="pn-result-counts">
                  <span className="pn-c-green">✓ {a.correct_count}</span>
                  <span className="pn-c-coral">✗ {a.incorrect_count}</span>
                  <span className="pn-muted">– {a.unanswered_count}</span>
                  <b>{Number(a.score || 0).toFixed(2)}</b>
                </span>
              )}
              <ArrowRight size={16} className="pn-muted" />
            </Link>
          );
        })}
        {!attempts.length && <p className="pn-muted pn-center" style={{ padding: 30 }}>Your first practice set is ahead. Results will be saved here automatically.</p>}
      </div>
    </AppShell>
  );
}
