import { db } from "@/lib/db";

/** The learning steps of a topic, in order. */
export const SECTIONS = ["understand", "shortcuts", "examples", "practice", "pyq"] as const;
export type Section = (typeof SECTIONS)[number];
/** Sections the learner marks by finishing them on the topic page. Practice is read from real attempts. */
const MARKABLE = new Set<string>(["understand", "shortcuts", "examples", "pyq"]);

export type TopicProgress = { done: Section[]; required: Section[]; completed: boolean };

/**
 * Works out which sections of a topic this learner has really gone through, and marks the topic completed
 * once every section that has content is done. A topic is never un-completed.
 *   understand / shortcuts: reached the end of the lesson slides
 *   examples:  revealed the solution of every solved example
 *   practice:  submitted a practice set (or wrote a task) with at least one answer
 *   pyq:       answered every previous-year question on the page, or took them as a timed test
 */
export async function syncTopicProgress(userId: string, chapterId: string): Promise<TopicProgress> {
  const { rows } = await db.query(
    `select coalesce(p.sections,'{}') sections,coalesce(p.status,'not_started') status,
       exists(select 1 from prepnest.solved_examples e where e.chapter_id=c.id and e.published) has_examples,
       exists(select 1 from prepnest.questions q where q.chapter_id=c.id and q.published and q.source_type='pyq')
         or exists(select 1 from prepnest.writing_tasks t where t.chapter_id=c.id and t.exam_label is not null) has_pyq,
       exists(select 1 from prepnest.quiz_attempts a where a.user_id=$1 and a.kind='practice' and c.id=any(a.chapter_ids)
         and a.status<>'in_progress' and coalesce(a.correct_count,0)+coalesce(a.incorrect_count,0)>0
         and coalesce(a.settings->>'source_type','mixed')<>'pyq')
         or exists(select 1 from prepnest.writing_attempts w join prepnest.writing_tasks t on t.id=w.task_id
           where w.user_id=$1 and t.chapter_id=c.id and t.exam_label is null and w.words>0) practised,
       exists(select 1 from prepnest.quiz_attempts a where a.user_id=$1 and a.kind='practice' and c.id=any(a.chapter_ids)
         and a.status<>'in_progress' and a.settings->>'source_type'='pyq')
         or exists(select 1 from prepnest.writing_attempts w join prepnest.writing_tasks t on t.id=w.task_id
           where w.user_id=$1 and t.chapter_id=c.id and t.exam_label is not null and w.words>0) pyq_tested
     from prepnest.chapters c left join prepnest.chapter_progress p on p.chapter_id=c.id and p.user_id=$1
     where c.id=$2`,
    [userId, chapterId],
  );
  const r = rows[0];
  if (!r) return { done: [], required: [], completed: false };
  const stored = new Set<string>(r.sections as string[]);
  const required = SECTIONS.filter((s) => (s === "examples" ? r.has_examples : s === "pyq" ? r.has_pyq : true));
  const done = SECTIONS.filter(
    (s) => (s === "practice" ? r.practised : s === "pyq" ? r.pyq_tested || stored.has("pyq") : stored.has(s)) || (s === "examples" && !r.has_examples),
  );
  let completed = r.status === "completed";
  if (!completed && required.every((s) => done.includes(s))) {
    await db.query(
      `insert into prepnest.chapter_progress(user_id,chapter_id,status,completed_at,updated_at) values($1,$2,'completed',now(),now())
       on conflict(user_id,chapter_id) do update set status='completed',completed_at=now(),updated_at=now()`,
      [userId, chapterId],
    );
    completed = true;
  }
  return { done: done.filter((s) => required.includes(s)), required, completed };
}

/** Records that the learner finished a section on the topic page, then re-checks completion. */
export async function markSection(userId: string, chapterId: string, section: string) {
  if (!MARKABLE.has(section)) throw new Error("Unknown section");
  await db.query(
    `insert into prepnest.chapter_progress(user_id,chapter_id,status,sections) values($1,$2,'in_progress',array[$3]::text[])
     on conflict(user_id,chapter_id) do update set sections=(select array(select distinct unnest(prepnest.chapter_progress.sections||array[$3]::text[]))),updated_at=now()`,
    [userId, chapterId, section],
  );
  return syncTopicProgress(userId, chapterId);
}
