import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, Brain, Lightbulb, Zap } from "lucide-react";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { currentExam, examTitle } from "@/lib/exam";
import { diagramFor } from "@/lib/diagram";
import type { Lesson } from "@/lib/content";
import { AppShell } from "@/components/app-shell";
import { Diagram } from "@/components/diagram";
import { PrintButton } from "@/components/print-button";

export const instant = false;

/** The formula & trick book: one revision card per topic, one subject at a time, printable. */
export default async function NotesPage({ searchParams }: { searchParams: Promise<{ subject?: string }> }) {
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const exam = await currentExam();
  const { subject: wanted } = await searchParams;
  const { rows: subjects } = await db.query(
    "select id,slug,name from prepnest.subjects where published and track=$1 and kind<>'descriptive' order by position",
    [exam],
  );
  const subject = subjects.find((s) => s.slug === wanted) ?? subjects[0];
  const { rows: topics } = subject
    ? await db.query(
        `select c.id,c.slug,c.title,c.description tagline,c.lesson,p.status
         from prepnest.chapters c left join prepnest.chapter_progress p on p.chapter_id=c.id and p.user_id=$2
         where c.subject_id=$1 and c.published order by c.position`,
        [subject.id, user.id],
      )
    : { rows: [] };

  return (
    <AppShell user={user} active="revision">
      <Link href="/revision" className="pn-back pn-no-print">
        <ArrowLeft size={15} /> Revision
      </Link>
      <header className="pn-page-head">
        <div>
          <p className="pn-kicker">{examTitle(exam).full}</p>
          <h1>Formula &amp; trick book</h1>
          <p className="pn-sub">One card per topic: the key ideas, the shortcuts, the traps and what to remember. Skim it before a mock or print it for the last week.</p>
        </div>
        <PrintButton />
      </header>

      <nav className="pn-tabs pn-notes-tabs pn-no-print">
        {subjects.map((s) => (
          <Link key={s.id} href={`/revision/notes?subject=${s.slug}`} className={s.id === subject?.id ? "on" : ""}>
            {s.name}
          </Link>
        ))}
      </nav>

      <nav className="pn-note-jump pn-no-print" aria-label="Jump to a topic">
        {topics.map((t) => (
          <a key={t.id} href={`#${t.slug}`}>
            {t.status === "completed" && "✓ "}
            {t.title}
          </a>
        ))}
      </nav>
      <h2 className="pn-section-title pn-print-only">{subject?.name}</h2>
      <div className="pn-notes">
        {topics.map((t) => {
          const L = (t.lesson ?? {}) as Lesson;
          return (
            <article key={t.id} id={t.slug} className="pn-card pn-note">
              <header>
                <div>
                  <h3>{t.title}</h3>
                  {t.tagline && <p className="pn-muted pn-small">{t.tagline}</p>}
                </div>
                <Link href={`/chapters/${t.id}`} className="pn-link pn-no-print">
                  {t.status === "completed" ? "Open topic" : "Learn this topic"} <ArrowRight size={14} />
                </Link>
              </header>
              {!!L.key_concepts?.length && (
                <section>
                  <h4>
                    <Lightbulb size={15} /> Key ideas
                  </h4>
                  <ul>
                    {L.key_concepts.map((k, i) => {
                      const d = diagramFor(t.slug, k.diagram);
                      return (
                        <li key={i}>
                          <b>{k.title}.</b> {k.body}
                          {d && <Diagram spec={d} compact />}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
              {!!L.shortcuts?.length && (
                <section>
                  <h4>
                    <Zap size={15} /> Shortcuts
                  </h4>
                  <ul>
                    {L.shortcuts.map((s, i) => (
                      <li key={i}>
                        <b>{s.title}:</b> {s.trick}
                        {s.example && <span className="pn-note-eg">e.g. {s.example}</span>}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <div className="pn-note-cols">
                {!!L.remember?.length && (
                  <section>
                    <h4>
                      <Brain size={15} /> Remember
                    </h4>
                    <ul>{L.remember.map((r, i) => <li key={i}>{r}</li>)}</ul>
                  </section>
                )}
                {!!L.common_mistakes?.length && (
                  <section className="warn">
                    <h4>
                      <AlertTriangle size={15} /> Avoid these traps
                    </h4>
                    <ul>{L.common_mistakes.map((r, i) => <li key={i}>{r}</li>)}</ul>
                  </section>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </AppShell>
  );
}
