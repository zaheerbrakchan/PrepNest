import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, Circle, Clock3, PlayCircle } from "lucide-react";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { AppShell } from "@/components/app-shell";
export const instant = false;

const IMPORTANCE: Record<string, string> = { high: "Must do", medium: "Important", low: "Good to know" };

export default async function SubjectDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const { rows: found } = await db.query("select id,name,slug,description,color from prepnest.subjects where slug=$1 and published", [slug]);
  const subject = found[0];
  if (!subject) notFound();
  const { rows: topics } = await db.query(
    `select c.id,c.title,c.description,c.estimated_minutes,c.importance,c.position,p.status,
       (select count(*)::int from prepnest.questions q where q.chapter_id=c.id and q.published) questions,
       (select max(a.accuracy)::float from prepnest.quiz_attempts a where a.user_id=$2 and c.id=any(a.chapter_ids) and a.status<>'in_progress') best
     from prepnest.chapters c left join prepnest.chapter_progress p on p.chapter_id=c.id and p.user_id=$2
     where c.subject_id=$1 and c.published order by c.position`,
    [subject.id, user.id],
  );
  const done = topics.filter((t) => t.status === "completed").length;
  return (
    <AppShell user={user} active="learn">
      <Link href="/subjects" className="pn-back">
        <ArrowLeft size={15} /> All subjects
      </Link>
      <header className={`pn-subject-hero tone-${subject.color}`}>
        <div>
          <p className="pn-kicker">Section</p>
          <h1>{subject.name}</h1>
          <p className="pn-sub">{subject.description}</p>
        </div>
        <div className="pn-hero-stat">
          <b>
            {done}/{topics.length}
          </b>
          <small>topics done</small>
        </div>
      </header>
      <ol className="pn-topic-path">
        {topics.map((t, i) => {
          const state = t.status === "completed" ? "done" : t.status === "in_progress" ? "doing" : "todo";
          return (
            <li key={t.id} className={`pn-topic ${state}`}>
              <span className="pn-topic-marker">{state === "done" ? <CheckCircle2 size={22} /> : state === "doing" ? <PlayCircle size={22} /> : <Circle size={22} />}</span>
              <Link href={`/chapters/${t.id}`} className="pn-topic-card">
                <span className="pn-topic-num">{String(i + 1).padStart(2, "0")}</span>
                <span className="pn-topic-body">
                  <b>{t.title}</b>
                  <small>{t.description}</small>
                  <span className="pn-topic-tags">
                    {t.importance && <span className={`pn-tag imp-${t.importance}`}>{IMPORTANCE[t.importance]}</span>}
                    <span className="pn-tag">
                      <Clock3 size={12} /> {t.estimated_minutes} min
                    </span>
                    <span className="pn-tag">{t.questions} questions</span>
                    {t.best !== null && <span className="pn-tag best">Best {Math.round(t.best)}%</span>}
                  </span>
                </span>
                <span className="pn-topic-cta">{state === "done" ? "Revise" : state === "doing" ? "Continue" : "Start"}</span>
              </Link>
            </li>
          );
        })}
      </ol>
      {!topics.length && <p className="pn-muted">Topics for this section are on the way.</p>}
    </AppShell>
  );
}
