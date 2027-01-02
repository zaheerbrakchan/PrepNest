import Link from "next/link";
import { ArrowRight, CalendarCheck, Check, FileText } from "lucide-react";
import { db } from "@/lib/db";
import type { ExamKey } from "@/lib/mock-plan";
import { studyPlanFor } from "@/lib/study-plan";

const DAY = 86_400_000;
const SUBJECT: Record<string, string> = {
  "rga-awareness": "GA",
  "rga-reasoning": "Reasoning",
  "rga-quant": "Quant",
  "rga-english": "English",
  "rga-descriptive": "Paper II",
};

function todayIST() {
  const d = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return Date.parse(`${d}T00:00:00Z`);
}
const fmt = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

type Topic = { id: string; slug: string; title: string; subject: string; status: string; started: boolean };

/** A fixed day-by-day plan up to the exam: today's topics with real progress ticks, and the whole plan folded below. */
export async function StudyPlanCard({ userId, exam, selectedDay }: { userId: string; exam: ExamKey; selectedDay?: number }) {
  const plan = studyPlanFor(exam);
  if (!plan) return null;
  const start = Date.parse(`${plan.start}T00:00:00Z`);
  const today = todayIST();
  const todayIndex = Math.max(0, Math.round((today - start) / DAY));
  if (todayIndex >= plan.days.length) return null;
  const index = selectedDay && selectedDay >= 1 && selectedDay <= plan.days.length ? selectedDay - 1 : todayIndex;

  const slugs = [...new Set(plan.days.flatMap((d) => d.topics))];
  const { rows } = await db.query(
    `select c.id,c.slug,c.title,s.slug subject,coalesce(p.status,'not_started') status,coalesce(array_length(p.sections,1),0)>0 started
     from prepnest.chapters c join prepnest.subjects s on s.id=c.subject_id
     left join prepnest.chapter_progress p on p.chapter_id=c.id and p.user_id=$3
     where c.published and s.published and s.track=$1 and c.slug=any($2::text[])`,
    [exam, slugs, userId],
  );
  const bySlug = new Map((rows as Topic[]).map((r) => [r.slug, r]));
  const day = plan.days[index];
  const topics = day.topics.map((s) => bySlug.get(s)).filter((t): t is Topic => !!t);
  const doneToday = topics.filter((t) => t.status === "completed").length;
  const seen = new Set(plan.days.slice(0, index).flatMap((d) => d.topics));

  return (
    <section className="pn-card pn-plan">
      <div className="pn-plan-head">
        <span className="pn-sprint-icon"><CalendarCheck size={20} /></span>
        <div>
          <p className="pn-kicker">
            Day {index + 1} of {plan.days.length} · {fmt(start + index * DAY)}
          </p>
          <h2>{plan.title}</h2>
          <p className="pn-muted pn-small">
            {doneToday}/{topics.length} of {index === todayIndex ? "today's" : "this day's"} topics done.
            {index === todayIndex ? " Behind? Pick any earlier day below and continue at your own pace." : " Pick up this day whenever you're ready; your progress is saved as usual."}
          </p>
        </div>
      </div>

      <ul className="pn-plan-today">
        {topics.map((t) => {
          const revise = seen.has(t.slug);
          return (
            <li key={t.slug} className={t.status === "completed" ? "is-done" : ""}>
              <span className="pn-plan-tick">{t.status === "completed" ? <Check size={14} /> : null}</span>
              <span className="pn-plan-subject">{SUBJECT[t.subject] ?? "Topic"}</span>
              <b>{t.title}</b>
              <small className="pn-muted">{t.status === "completed" ? (revise ? "revise" : "done") : revise ? "revise" : t.started ? "started" : "new"}</small>
              {revise && t.status === "completed" ? (
                <Link href={`/revision/notes?subject=${t.subject}&topic=${t.slug}`} className="pn-btn pn-btn-ghost pn-btn-sm">
                  Tricks
                </Link>
              ) : (
                <Link href={`/chapters/${t.id}`} className="pn-btn pn-btn-soft pn-btn-sm">
                  {t.status === "completed" ? "Open" : t.started ? "Continue" : "Start"}
                </Link>
              )}
            </li>
          );
        })}
        {day.mock && (
          <li>
            <span className="pn-plan-tick"><FileText size={13} /></span>
            <span className="pn-plan-subject">Paper</span>
            <b>{day.mock === "full" ? "One full Phase I paper" : "One section test"}</b>
            <small className="pn-muted">timed</small>
            <Link href="/mocks" className="pn-btn pn-btn-primary pn-btn-sm">
              Papers <ArrowRight size={13} />
            </Link>
          </li>
        )}
      </ul>
      {day.note && <p className="pn-plan-note">{day.note}</p>}

      <details className="pn-plan-all">
        <summary>Choose a day · See the whole plan</summary>
        <ol>
          {plan.days.map((d, i) => {
            const list = d.topics.map((s) => bySlug.get(s)).filter((t): t is Topic => !!t);
            const done = list.length > 0 && list.every((t) => t.status === "completed");
            return (
              <li key={i} className={`${i === index ? "is-today" : ""} ${done ? "is-done" : ""}`}>
                <span className="pn-plan-day">
                  Day {i + 1}
                  <small>{fmt(start + i * DAY)}</small>
                </span>
                <span>
                  {list.map((t) => t.title).join(" · ")}
                  {d.mock ? (d.mock === "full" ? " · full paper" : " · section test") : ""}
                </span>
                {i === index ? (
                  <span className="pn-plan-selected">{i === todayIndex ? "Today" : "Selected"}</span>
                ) : (
                  <Link href={`/dashboard?planDay=${i + 1}`} className="pn-plan-select">Open day</Link>
                )}
                {done && <Check size={15} className="pn-plan-alldone" />}
              </li>
            );
          })}
        </ol>
      </details>
    </section>
  );
}
