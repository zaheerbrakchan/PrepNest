import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { aiEnabled } from "@/lib/ai";
import type { Lesson } from "@/lib/content";
import { diagramFor, diagramTypesFor, figureFor } from "@/lib/diagram";
import { pyqLabel } from "@/lib/content";
import { AppShell } from "@/components/app-shell";
import { TopicLearn } from "@/components/topic-learn";
import { syncTopicProgress } from "@/lib/topic-progress";
export const instant = false;

export default async function ChapterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string }> }) {
  const { id } = await params;
  const { step } = await searchParams;
  await ensureSchema();
  const user = await sessionUser();
  if (!user) redirect("/login");
  const { rows } = await db.query(
    `select c.id,c.slug,c.title,c.description,c.position,c.subject_id,c.estimated_minutes,c.importance,c.lesson,s.name subject_name,s.slug subject_slug,s.color,s.track,s.kind subject_kind
     from prepnest.chapters c join prepnest.subjects s on s.id=c.subject_id where c.id=$1 and c.published and s.published`,
    [id],
  );
  const chapter = rows[0];
  if (!chapter) notFound();
  // Opening a topic marks it as started (never downgrades a completed topic).
  await db.query(
    "insert into prepnest.chapter_progress(user_id,chapter_id,status) values($1,$2,'in_progress') on conflict(user_id,chapter_id) do nothing",
    [user.id, id],
  );
  const [progress, { rows: examples }, { rows: counts }, { rows: attempts }, { rows: checks }, { rows: allTasks }, { rows: pyqs }] = await Promise.all([
    syncTopicProgress(user.id, id),
    db.query("select prompt,steps,answer,shortcut,difficulty,diagram,options,correct_answer from prepnest.solved_examples where chapter_id=$1 and published order by position", [id]),
    db.query(
      `select count(*)::int total,count(*) filter(where q.source_type='ai_generated')::int ai,
         count(*) filter(where not exists(
           select 1 from prepnest.quiz_attempt_items i join prepnest.quiz_attempts a on a.id=i.attempt_id
           where i.question_id=q.id and a.user_id=$2))::int unseen
       from prepnest.questions q where q.chapter_id=$1 and q.published and q.source_type<>'pyq'`,
      [id, user.id],
    ),
    db.query(
      "select id,accuracy,correct_count,submitted_at from prepnest.quiz_attempts where user_id=$1 and $2=any(chapter_ids) and status<>'in_progress' order by submitted_at desc limit 3",
      [user.id, id],
    ),
    // Short, self-contained easy questions used as "Try it yourself" cards inside the lesson.
    db.query(
      `select prompt,options,correct_answer,explanation,shortcut from prepnest.questions
       where chapter_id=$1 and published and passage is null and source_type='practice'
       order by (difficulty='easy') desc, (difficulty='medium') desc, length(prompt), seed_key limit 3`,
      [id],
    ),
    db.query(
      `select t.id,t.kind,t.prompt,t.word_limit,t.minutes,t.marks,t.exam_label,
         (select count(*)::int from prepnest.writing_attempts w where w.task_id=t.id and w.user_id=$2) tries,
         (select max(w.score)::float from prepnest.writing_attempts w where w.task_id=t.id and w.user_id=$2) best
       from prepnest.writing_tasks t where t.chapter_id=$1 order by t.position`,
      [id, user.id],
    ),
    db.query(
      `select id,exam,exam_year,exam_stage,source_note,prompt,passage,options,correct_answer,explanation,solution_steps,shortcut,difficulty,diagram,figure
       from prepnest.questions where chapter_id=$1 and published and source_type='pyq' order by seed_key`,
      [id],
    ),
  ]);
  // The next topic to suggest once this one is complete: the next unfinished one in this subject.
  const { rows: nextRows } = await db.query(
    `select c.id,c.title from prepnest.chapters c
     left join prepnest.chapter_progress p on p.chapter_id=c.id and p.user_id=$3
     where c.subject_id=$1 and c.published and c.id<>$2 and p.completed_at is null
     order by (c.position<$4), c.position limit 1`,
    [chapter.subject_id, id, user.id, chapter.position],
  );
  const tasks = allTasks.filter((t) => !t.exam_label);
  const pyqTasks = allTasks.filter((t) => t.exam_label);
  return (
    <AppShell user={user} active="learn">
      <Link href={`/subjects/${chapter.subject_slug}`} className="pn-back">
        <ArrowLeft size={15} /> {chapter.subject_name}
      </Link>
      <TopicLearn
        chapter={{
          id: chapter.id,
          title: chapter.title,
          tagline: chapter.description,
          minutes: chapter.estimated_minutes,
          importance: chapter.importance,
          subject: chapter.subject_name,
          color: chapter.color,
          track: chapter.track,
          next: nextRows[0] ? { href: `/chapters/${nextRows[0].id}`, title: nextRows[0].title } : null,
        notesHref: chapter.subject_kind === "descriptive" ? null : `/revision/notes?subject=${chapter.subject_slug}&topic=${chapter.slug}`,
        }}
        lesson={cleanLesson(chapter.lesson as Lesson, chapter.slug)}
        examples={examples.map((e) => ({ ...e, diagram: diagramFor(chapter.slug, e.diagram) }))}
        canDraw={diagramTypesFor(chapter.slug).length > 0}
        tasks={tasks}
        progress={progress}
        questionCount={counts[0].total}
        unseenCount={counts[0].unseen}
        attempts={attempts.map((a) => ({ id: a.id, accuracy: Number(a.accuracy || 0), when: new Date(a.submitted_at).toLocaleDateString("en-IN", { dateStyle: "medium" }) }))}
        aiEnabled={aiEnabled()}
        checks={checks}
        pyqs={pyqs.map((q) => ({
          id: q.id, label: pyqLabel(q.exam, q.exam_year, q.exam_stage), source_note: q.source_note, prompt: q.prompt, passage: q.passage, options: q.options,
          correct_answer: q.correct_answer, explanation: q.explanation, solution_steps: q.solution_steps ?? [], shortcut: q.shortcut, difficulty: q.difficulty,
          diagram: diagramFor(chapter.slug, q.diagram), figure: figureFor(chapter.slug, q.figure),
        }))}
        pyqTasks={pyqTasks}
        initialStep={step}
      />
    </AppShell>
  );
}

/** Keep lesson pictures only where the topic allows them. */
function cleanLesson(lesson: Lesson, slug: string): Lesson {
  return {
    ...lesson,
    key_concepts: lesson.key_concepts?.map((k) => ({ ...k, diagram: diagramFor(slug, k.diagram) ?? undefined })),
    shortcuts: lesson.shortcuts?.map((k) => ({ ...k, diagram: diagramFor(slug, k.diagram) ?? undefined })),
  };
}
