import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Clock3 } from "lucide-react";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { AppShell } from "@/components/app-shell";
import { Ring } from "@/components/ring";
import { currentExam, examTitle } from "@/lib/exam";
export const instant = false;

const PATTERN: Record<string, string> = {
  "quantitative-aptitude": "35 questions · 20 min",
  "reasoning-ability": "35 questions · 20 min",
  "english-language": "30 questions · 20 min",
  "banking-awareness": "Mains · 50 questions · 35 min",
  "descriptive-writing": "Mains · essay + comprehension · 30 min",
  "lsb-reasoning": "25 questions · 25 marks",
  "lsb-awareness": "25 questions · 25 marks",
  "lsb-quant": "25 questions · 25 marks",
  "lsb-english": "25 questions · 25 marks",
  "rga-reasoning": "50 questions · 45 min",
  "rga-quant": "50 questions · 45 min",
  "rga-english": "20 questions · 15 min",
  "rga-awareness": "50 questions · 30 min",
  "rga-descriptive": "Paper II · 2 essays + précis · 45 min",
};

function emoji(slug: string) {
  if (slug.includes("descriptive")) return "✍️";
  if (slug.includes("banking") || slug.includes("awareness")) return "🏦";
  if (slug.includes("data") || slug.includes("quant")) return slug.includes("data") ? "📊" : "🔢";
  if (slug.includes("reason")) return "🧩";
  return "📖";
}

const TRACKS = [
  { key: "prelims", kicker: "Section 1 · Prelims", title: "Prelims syllabus", text: "Three sections, each timed separately (60 minutes in all). Finish these first — prelims mock tests unlock when every topic is done." },
  { key: "mains", kicker: "Section 2 · Mains", title: "Mains syllabus", text: "Four objective tests (170 questions, 160 minutes) plus a 30-minute descriptive paper. Banking & economy awareness is new in mains." },
  { key: "rbi", kicker: "Phase I · exam on 18 January 2027", title: "Phase I syllabus", text: "Paper I: 170 questions in 135 minutes, each section timed (Reasoning 45, Quant & DI 45, English 15, Awareness 30), ⅓ mark off per wrong answer. Paper II: two essays and a précis in 45 minutes. Mock tests are open from day one." },
  { key: "ladakh", kicker: "Paper-I · common to all posts", title: "Paper-I syllabus", text: "100 questions, 100 marks, 90 minutes, one timer, 0.25 marks off per wrong answer. Mock tests unlock when every topic is done." },
];

export default async function SubjectsPage() {
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const exam = await currentExam();
  const { rows: subjects } = await db.query(
    `select s.id,s.name,s.slug,s.description,s.color,s.track,s.kind,count(c.id)::int topics,
       count(p.chapter_id) filter(where p.status='completed')::int completed,
       (select count(*)::int from prepnest.questions q join prepnest.chapters c2 on c2.id=q.chapter_id where c2.subject_id=s.id and q.published) questions
     from prepnest.subjects s
     left join prepnest.chapters c on c.subject_id=s.id and c.published
     left join prepnest.chapter_progress p on p.chapter_id=c.id and p.user_id=$1
     where s.published and s.track=$2 group by s.id order by s.position`,
    [user.id, exam],
  );
  return (
    <AppShell user={user} active="learn">
      <header className="pn-page-head">
        <div>
          <p className="pn-kicker">{examTitle(exam).family}</p>
          <h1>What do you want to learn today?</h1>
          <p className="pn-sub">Pick a section, then go topic by topic.{exam === "prelims" || exam === "mains" ? " Switch between Prelims and Mains in the menu." : ""}</p>
        </div>
      </header>
      {TRACKS.filter((t) => t.key === exam).map((t) => {
        const list = subjects.filter((s) => (s.track || "prelims") === t.key);
        if (!list.length) return null;
        return (
          <section key={t.key} id={t.key} className="pn-track">
            <div className="pn-track-head">
              <p className="pn-kicker">{t.kicker}</p>
              <h2>{t.title}</h2>
              <p className="pn-muted">{t.text}</p>
            </div>
            <div className="pn-subject-cards">
              {list.map((s) => {
                const pct = s.topics ? Math.round((100 * s.completed) / s.topics) : 0;
                return (
                  <Link key={s.id} href={`/subjects/${s.slug}`} className={`pn-subject-card tone-${s.color}`}>
                    <div className="pn-subject-card-top">
                      <span className="pn-subject-emoji">{emoji(s.slug)}</span>
                      <Ring value={pct} size={58} stroke={6} color="var(--tone)" />
                    </div>
                    <h2>{s.name}</h2>
                    <p>{s.description}</p>
                    <div className="pn-subject-meta">
                      <span>{s.topics} topics</span>
                      {s.kind === "descriptive" ? <span>writing tasks</span> : <span>{s.questions} questions</span>}
                      {PATTERN[s.slug] && (
                        <span>
                          <Clock3 size={13} /> {PATTERN[s.slug]}
                        </span>
                      )}
                    </div>
                    <span className="pn-subject-go">
                      {s.completed ? "Continue" : "Start"} <ArrowRight size={15} />
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
    </AppShell>
  );
}
