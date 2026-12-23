import { db } from "@/lib/db";
import type { ExamKey } from "@/lib/mock-plan";

/**
 * Review tools that work whenever the learner wants, with no schedule:
 *  - Mistake notebook: every question whose LATEST answer was wrong. Answer it right once and it leaves.
 *  - Quick review: a short mixed set from finished topics, the ones practised longest ago first.
 *
 * A question is identified by its text (prompt + passage), so the same question counts as one
 * whether it came from practice, a mock, previous years or a retry.
 */

export type Mistake = {
  key: string;
  prompt: string;
  passage: string | null;
  options: { id: string; text: string }[];
  correct_answer: string;
  user_answer: string;
  explanation: string;
  solution_steps: string[];
  shortcut: string | null;
  difficulty: string;
  diagram: unknown;
  figure: unknown;
  source_type: string;
  chapter_id: string;
  chapter: string;
  slug: string;
  subject: string;
  subject_slug: string;
};

export async function mistakes(userId: string, exam: ExamKey, chapterId?: string): Promise<Mistake[]> {
  const { rows } = await db.query(
    `with answered as (
       select distinct on (md5(i.prompt || coalesce(i.passage, '')))
         md5(i.prompt || coalesce(i.passage, '')) key, i.*, coalesce(a.submitted_at, a.started_at) at
       from prepnest.quiz_attempt_items i
       join prepnest.quiz_attempts a on a.id = i.attempt_id
       where a.user_id = $1 and a.status in ('submitted', 'expired') and i.user_answer is not null
       order by md5(i.prompt || coalesce(i.passage, '')), coalesce(a.submitted_at, a.started_at) desc, i.position
     )
     select x.key, x.prompt, x.passage, x.options, x.correct_answer, x.user_answer, x.explanation, x.solution_steps, x.shortcut,
            x.difficulty, x.diagram, x.figure, x.source_type, c.id chapter_id, c.title chapter, c.slug, s.name subject, s.slug subject_slug
     from answered x
     left join prepnest.questions q on q.id = x.question_id
     join prepnest.chapters c on c.id = coalesce(q.chapter_id, (select c2.id from prepnest.chapters c2 where c2.slug = x.topic limit 1))
     join prepnest.subjects s on s.id = c.subject_id
     where x.is_correct is false and s.track = $2 and c.published and s.published and ($3::uuid is null or c.id = $3)
     order by s.position, c.position, x.at desc`,
    [userId, exam, chapterId ?? null],
  );
  return rows as Mistake[];
}

/** Topics the learner has practised (or completed), the ones practised longest ago first. */
export async function reviewTopics(userId: string, exam: ExamKey) {
  const { rows } = await db.query(
    `select c.id, c.title, c.slug,
       (select max(coalesce(a.submitted_at, a.started_at)) from prepnest.quiz_attempts a
         where a.user_id = $1 and a.status in ('submitted', 'expired') and c.id = any(a.chapter_ids)) last_at
     from prepnest.chapters c
     join prepnest.subjects s on s.id = c.subject_id
     left join prepnest.chapter_progress p on p.chapter_id = c.id and p.user_id = $1
     where s.track = $2 and c.published and s.published
       and (p.status = 'completed' or 'practice' = any(p.sections) or exists (
         -- a submitted practice set on this topic (not a review or retry)
         select 1 from prepnest.quiz_attempts a
         where a.user_id = $1 and a.kind = 'practice' and a.status in ('submitted', 'expired')
           and c.id = any(a.chapter_ids) and coalesce(a.settings->>'review', '') <> 'true'
           and coalesce(a.settings->>'source_type', '') <> 'pyq' and coalesce(a.correct_count, 0) + coalesce(a.incorrect_count, 0) > 0))
       and exists (select 1 from prepnest.questions q where q.chapter_id = c.id and q.published and q.source_type <> 'pyq')
     order by last_at nulls first, s.position, c.position`,
    [userId, exam],
  );
  return rows as { id: string; title: string; slug: string; last_at: string | null }[];
}
