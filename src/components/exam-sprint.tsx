import Link from "next/link";
import { ArrowRight, BookMarked, CalendarDays, Layers, NotebookPen, Zap } from "lucide-react";
import { db } from "@/lib/db";
import { EXAMS, expandBlueprint, type ExamKey, type Slot } from "@/lib/mock-plan";
import { StartButton } from "@/components/start-button";

const DAY = 86_400_000;
/** The card shows from this many days before the first exam day until the last one. */
const SHOW_FROM_DAYS = 21;

function todayIST() {
  const d = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return Date.parse(`${d}T00:00:00Z`);
}
const fmt = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * Last-days card for an exam that is close: the exam days, a short routine that needs no lectures,
 * and the topics that carry the most marks with a one-tap 10-question drill and a link to the trick card.
 */
export async function ExamSprint({ userId, exam }: { userId: string; exam: ExamKey }) {
  const cfg = EXAMS[exam];
  const dates = cfg.examDates ?? [];
  if (!dates.length) return null;
  const today = todayIST();
  const first = Date.parse(`${dates[0]}T00:00:00Z`);
  const last = Date.parse(`${dates.at(-1)}T00:00:00Z`);
  if (today > last || first - today > SHOW_FROM_DAYS * DAY) return null;
  const daysLeft = Math.round((first - today) / DAY);

  // Marks each topic carries in one paper (questions × marks per question of its section).
  const plan: Record<string, Slot[]> = exam === "prelims" ? expandBlueprint() : cfg.blueprint;
  const weight = new Map<string, number>();
  for (const s of cfg.sections) for (const slot of plan[s.key] ?? []) weight.set(slot.topic, (weight.get(slot.topic) ?? 0) + (slot.count * s.marks) / s.questions);
  const { rows } = await db.query(
    `select c.id,c.slug,c.title,s.slug subject,
       (select round(100.0*sum(a.correct_count)/nullif(sum(a.correct_count+a.incorrect_count),0))::int
          from prepnest.quiz_attempts a where a.user_id=$3 and a.kind='practice' and a.status<>'in_progress' and c.id=any(a.chapter_ids)) acc
     from prepnest.chapters c join prepnest.subjects s on s.id=c.subject_id
     where c.published and s.published and s.track=$1 and c.slug=any($2::text[])`,
    [exam, [...weight.keys()], userId],
  );
  const topics = (rows as { id: string; slug: string; title: string; subject: string; acc: number | null }[])
    .map((r) => ({ ...r, marks: weight.get(r.slug) ?? 0 }))
    .sort((a, b) => b.marks - a.marks)
    .slice(0, 8);
  const total = cfg.sections.reduce((n, s) => n + s.marks, 0);
  const share = Math.round((100 * topics.reduce((n, t) => n + t.marks, 0)) / total);
  const days = dates.length > 1 ? `${dates.slice(0, -1).map(fmt).join(", ")} and ${fmt(dates.at(-1)!)}` : fmt(dates[0]);

  return (
    <section className="pn-card pn-sprint">
      <div className="pn-sprint-head">
        <span className="pn-sprint-icon"><CalendarDays size={20} /></span>
        <div>
          <p className="pn-kicker">{daysLeft > 0 ? `${daysLeft} day${daysLeft === 1 ? "" : "s"} to go` : "Exam days are here · all the best!"}</p>
          <h2>{cfg.name} exam: {days}</h2>
          <p className="pn-muted pn-small">{dates.length > 1 ? "Your own date and shift are on your admit card. " : ""}No time for every lesson? This routine works without them.</p>
        </div>
      </div>

      <ol className="pn-sprint-steps">
        <li>
          <Layers size={16} /> <span><b>One paper a day:</b> a full paper, or a section test for your weakest section.</span>
          <Link href="/mocks" className="pn-link">Papers <ArrowRight size={13} /></Link>
        </li>
        <li>
          <NotebookPen size={16} /> <span><b>Read the solutions</b> of what you got wrong, then clear them from the mistake notebook.</span>
          <Link href="/revision/mistakes" className="pn-link">Notebook <ArrowRight size={13} /></Link>
        </li>
        <li>
          <Zap size={16} /> <span><b>10-question drills</b> on the topics below: they carry the most marks.</span>
        </li>
        <li>
          <BookMarked size={16} /> <span><b>Skim the trick book</b> before you sleep: shortcuts, formulas and traps only.</span>
          <Link href="/revision/notes" className="pn-link">Trick book <ArrowRight size={13} /></Link>
        </li>
      </ol>

      <h3 className="pn-sprint-sub">Where most marks are · these {topics.length} topics are about {share}% of the paper</h3>
      <ul className="pn-sprint-topics">
        {topics.map((t) => (
          <li key={t.id}>
            <div>
              <b>{t.title}</b>
              <small className="pn-muted">
                ~{Math.round(t.marks)} marks{t.acc !== null ? ` · your practice accuracy ${t.acc}%` : ""}
              </small>
            </div>
            <div className="pn-row-tight">
              <Link href={`/revision/notes?subject=${t.subject}&topic=${t.slug}`} className="pn-btn pn-btn-ghost pn-btn-sm">
                Tricks
              </Link>
              <StartButton endpoint="/api/drill/start" body={{ chapterId: t.id }} className="pn-btn pn-btn-soft pn-btn-sm">
                Drill 10
              </StartButton>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
