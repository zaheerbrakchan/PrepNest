import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2, RotateCcw, XCircle, Zap } from "lucide-react";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { currentExam, examTitle } from "@/lib/exam";
import { mistakes, type Mistake } from "@/lib/review";
import { diagramFor, figureFor } from "@/lib/diagram";
import { AppShell } from "@/components/app-shell";
import { StartButton } from "@/components/start-button";
import { Diagram } from "@/components/diagram";

export const instant = false;

export default async function MistakesPage() {
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const exam = await currentExam();
  const list = await mistakes(user.id, exam);
  // Group by subject, then topic (already sorted that way).
  const groups: { subject: string; topics: { id: string; title: string; slug: string; items: Mistake[] }[] }[] = [];
  for (const m of list) {
    let g = groups.find((x) => x.subject === m.subject);
    if (!g) groups.push((g = { subject: m.subject, topics: [] }));
    let t = g.topics.find((x) => x.id === m.chapter_id);
    if (!t) g.topics.push((t = { id: m.chapter_id, title: m.chapter, slug: m.slug, items: [] }));
    t.items.push(m);
  }

  return (
    <AppShell user={user} active="revision">
      <Link href="/revision" className="pn-back">
        <ArrowLeft size={15} /> Revision
      </Link>
      <header className="pn-page-head">
        <div>
          <p className="pn-kicker">{examTitle(exam).full}</p>
          <h1>Mistake notebook</h1>
          <p className="pn-sub">
            Questions you got wrong, kept until you get them right. Read the working, then retry. A question leaves as soon as you answer it correctly.
          </p>
        </div>
        {list.length > 0 && (
          <StartButton endpoint="/api/review/start" body={{ mode: "mistakes" }}>
            <RotateCcw size={15} /> Retry {Math.min(list.length, 15)} mistakes
          </StartButton>
        )}
      </header>

      {!list.length ? (
        <section className="pn-card pn-empty">
          <CheckCircle2 size={28} />
          <h2>Nothing to fix right now</h2>
          <p className="pn-muted">When you get a question wrong in practice, previous years or a mock, it is saved here so you can come back to it.</p>
        </section>
      ) : (
        groups.map((g) => (
          <section key={g.subject} className="pn-mistake-group">
            <h2 className="pn-section-title">{g.subject}</h2>
            {g.topics.map((t) => (
              <article key={t.id} className="pn-card pn-mistake-topic">
                <div className="pn-card-head">
                  <h3>
                    {t.title} <span className="pn-tag">{t.items.length}</span>
                  </h3>
                  <StartButton endpoint="/api/review/start" body={{ mode: "mistakes", chapterId: t.id }} className="pn-btn pn-btn-soft">
                    <RotateCcw size={14} /> Retry these
                  </StartButton>
                </div>
                {t.items.map((m) => {
                  const figure = figureFor(m.slug, m.figure);
                  const diagram = diagramFor(m.slug, m.diagram);
                  return (
                    <details key={m.key} className="pn-mistake">
                      <summary>
                        <XCircle size={16} /> <span>{m.prompt}</span>
                      </summary>
                      <div className="pn-mistake-body">
                        {m.passage && <p className="pn-passage">{m.passage}</p>}
                        {figure && <Diagram spec={figure} />}
                        <ul className="pn-mistake-opts">
                          {m.options.map((o) => (
                            <li key={o.id} className={o.id === m.correct_answer ? "right" : o.id === m.user_answer ? "wrong" : ""}>
                              <b>{o.id}</b> {o.text}
                              {o.id === m.correct_answer ? <em>Correct</em> : o.id === m.user_answer ? <em>Your answer</em> : null}
                            </li>
                          ))}
                        </ul>
                        {m.explanation && <p>{m.explanation}</p>}
                        {m.solution_steps?.length > 0 && (
                          <ol className="pn-steps">
                            {m.solution_steps.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ol>
                        )}
                        {m.shortcut && (
                          <p className="pn-shortcut">
                            <Zap size={14} /> <b>Shortcut:</b> {m.shortcut}
                          </p>
                        )}
                        {diagram && <Diagram spec={diagram} />}
                      </div>
                    </details>
                  );
                })}
              </article>
            ))}
          </section>
        ))
      )}
    </AppShell>
  );
}
