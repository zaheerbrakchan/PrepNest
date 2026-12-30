import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, Check, Printer } from "lucide-react";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { currentExam, examTitle } from "@/lib/exam";
import { diagramFor } from "@/lib/diagram";
import type { Lesson } from "@/lib/content";
import { AppShell } from "@/components/app-shell";
import { NoteCard, type NoteData } from "@/components/note-card";
import { PrintButton } from "@/components/print-button";

export const instant = false;

type TopicRow = { id: string; slug: string; title: string; tagline: string | null; lesson: Lesson | null; status: string | null };

function noteData(t: TopicRow): NoteData {
  const L = (t.lesson ?? {}) as Lesson;
  return {
    concepts: (L.key_concepts ?? []).map((k) => ({ title: k.title, body: k.body, example: k.example, diagram: diagramFor(t.slug, k.diagram) })),
    shortcuts: (L.shortcuts ?? []).map((s) => ({ title: s.title, trick: s.trick, why: s.why, example: s.example, diagram: diagramFor(t.slug, s.diagram) })),
    remember: L.remember ?? [],
    traps: L.common_mistakes ?? [],
  };
}

/**
 * The formula & trick book: pick a subject, then a topic; one topic's card is shown at a time.
 * ?topic=all shows the whole subject, for printing.
 */
export default async function NotesPage({ searchParams }: { searchParams: Promise<{ subject?: string; topic?: string }> }) {
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const exam = await currentExam();
  const { subject: wantedSubject, topic: wantedTopic } = await searchParams;
  const { rows: subjects } = await db.query(
    "select id,slug,name from prepnest.subjects where published and track=$1 and kind<>'descriptive' order by position",
    [exam],
  );
  const subject = subjects.find((s) => s.slug === wantedSubject) ?? subjects[0];
  const { rows } = subject
    ? await db.query(
        `select c.id,c.slug,c.title,c.description tagline,c.lesson,p.status
         from prepnest.chapters c left join prepnest.chapter_progress p on p.chapter_id=c.id and p.user_id=$2
         where c.subject_id=$1 and c.published order by c.position`,
        [subject.id, user.id],
      )
    : { rows: [] };
  const topics = rows as TopicRow[];
  const all = wantedTopic === "all";
  const index = Math.max(0, topics.findIndex((t) => t.slug === wantedTopic));
  const topic = topics[index];
  const prev = topics[index - 1];
  const next = topics[index + 1];
  const href = (slug: string) => `/revision/notes?subject=${subject?.slug}&topic=${slug}`;

  return (
    <AppShell user={user} active="revision">
      <Link href="/revision" className="pn-back pn-no-print">
        <ArrowLeft size={15} /> Revision
      </Link>
      <header className="pn-page-head">
        <div>
          <p className="pn-kicker">{examTitle(exam).full}</p>
          <h1>Formula &amp; trick book</h1>
          <p className="pn-sub">Pick a subject, then a topic. Each card shows the shortcuts, what to remember, the key ideas and the traps — one at a time.</p>
        </div>
        <PrintButton label={all ? "Print / save as PDF" : "Print this topic"} />
      </header>

      <nav className="pn-tabs pn-notes-tabs pn-no-print" aria-label="Subject">
        {subjects.map((s) => (
          <Link key={s.id} href={`/revision/notes?subject=${s.slug}`} className={s.id === subject?.id ? "on" : ""}>
            {s.name}
          </Link>
        ))}
      </nav>

      <div className="pn-notes-layout">
        <aside className="pn-notes-picker pn-no-print" aria-label="Topic">
          <p className="pn-notes-picker-head">
            {topics.length} topics
            <Link href={`/revision/notes?subject=${subject?.slug}&topic=all`} className={all ? "on" : ""}>
              <Printer size={13} /> Whole subject
            </Link>
          </p>
          <ul>
            {topics.map((t, i) => (
              <li key={t.id}>
                <Link href={href(t.slug)} className={!all && t.id === topic?.id ? "on" : ""}>
                  <span className="pn-notes-num">{t.status === "completed" ? <Check size={12} /> : i + 1}</span>
                  {t.title}
                </Link>
              </li>
            ))}
          </ul>
        </aside>

        <div className="pn-notes-main">
          {all ? (
            <>
              <h2 className="pn-section-title">{subject?.name} · all topics</h2>
              {topics.map((t) => (
                <article key={t.id} className="pn-card pn-note-one">
                  <header>
                    <h3>{t.title}</h3>
                    {t.tagline && <p className="pn-muted pn-small">{t.tagline}</p>}
                  </header>
                  <NoteCard data={noteData(t)} expanded />
                </article>
              ))}
            </>
          ) : topic ? (
            <article className="pn-card pn-note-one">
              <header>
                <div>
                  <small className="pn-muted">
                    {subject?.name} · topic {index + 1} of {topics.length}
                  </small>
                  <h2>{topic.title}</h2>
                  {topic.tagline && <p className="pn-muted">{topic.tagline}</p>}
                </div>
                <Link href={`/chapters/${topic.id}`} className="pn-btn pn-btn-ghost pn-btn-sm pn-no-print">
                  <BookOpen size={14} /> {topic.status === "completed" ? "Open topic" : "Learn this topic"}
                </Link>
              </header>
              <NoteCard key={topic.id} data={noteData(topic)} />
              <footer className="pn-note-nav pn-no-print">
                {prev ? (
                  <Link href={href(prev.slug)} className="pn-btn pn-btn-ghost">
                    <ArrowLeft size={15} /> {prev.title}
                  </Link>
                ) : (
                  <span />
                )}
                {next && (
                  <Link href={href(next.slug)} className="pn-btn pn-btn-soft">
                    {next.title} <ArrowRight size={15} />
                  </Link>
                )}
              </footer>
            </article>
          ) : (
            <p className="pn-muted">No topics here yet.</p>
          )}
        </div>
      </div>
    </AppShell>
  );
}
