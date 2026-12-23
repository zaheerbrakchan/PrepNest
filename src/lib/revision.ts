import { db } from "@/lib/db";
import type { ExamKey } from "@/lib/mock-plan";

const EXAM_SQL = "coalesce(settings->>'exam','prelims')";

/** The revision plan appears after this many full mocks, and looks at the latest few. */
export const REVISION_AFTER_MOCKS = 3;
export const REVISION_WINDOW = 4;
const SLOW_SECONDS = 60;

export type WeakTopic = {
  slug: string;
  title: string;
  chapterId: string | null;
  subject: string;
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  accuracy: number;
  avgSeconds: number;
  /** What kind of mistake dominates, in plain words. */
  mistake: "wrong" | "skipped" | "slow";
  /** Accuracy in the latest mock vs the earlier mocks in the window (null if the topic wasn't in both). */
  trend: { earlier: number; latest: number } | null;
  practisedSince: { sets: number; best: number };
};

/**
 * Finds where a learner loses marks, from their latest mock tests: the 3–4 weakest topics, the weakest section,
 * what kind of mistakes they make, and what they've already revised since the last mock.
 */
export async function weaknessReport(userId: string, exam: ExamKey = "prelims") {
  const { rows: mocks } = await db.query(
    `select id,title,submitted_at,score::float,section_scores,settings from prepnest.quiz_attempts
     where user_id=$1 and kind in ('mock','ai_mock') and status<>'in_progress' and ${EXAM_SQL}=$3 order by submitted_at desc limit $2`,
    [userId, REVISION_WINDOW, exam],
  );
  const { rows: countRows } = await db.query(
    `select count(*)::int n from prepnest.quiz_attempts where user_id=$1 and kind in ('mock','ai_mock') and status<>'in_progress' and ${EXAM_SQL}=$2`,
    [userId, exam],
  );
  const mocksTaken = countRows[0].n as number;
  const ready = mocksTaken >= REVISION_AFTER_MOCKS;
  if (!mocks.length) return { mocksTaken, ready, mocks: [], sections: [], weak: [] as WeakTopic[], revisionTest: null, lastMockAt: null };

  const ids = mocks.map((m) => m.id);
  const latestId = mocks[0].id;
  const lastMockAt = mocks[0].submitted_at as string;
  const { rows: items } = await db.query(
    `select i.attempt_id,i.topic,i.is_correct,i.user_answer,i.time_spent_seconds from prepnest.quiz_attempt_items i
     where i.attempt_id=any($1::uuid[]) and i.topic is not null`,
    [ids],
  );

  // Topic stats across the window, plus latest-vs-earlier for the trend.
  type Acc = { total: number; correct: number; wrong: number; skipped: number; secs: number; latestT: number; latestC: number; earlierT: number; earlierC: number };
  const stats = new Map<string, Acc>();
  for (const i of items) {
    const s = stats.get(i.topic) ?? { total: 0, correct: 0, wrong: 0, skipped: 0, secs: 0, latestT: 0, latestC: 0, earlierT: 0, earlierC: 0 };
    s.total++;
    if (i.is_correct) s.correct++;
    else if (i.user_answer) s.wrong++;
    else s.skipped++;
    s.secs += i.time_spent_seconds || 0;
    if (i.attempt_id === latestId) {
      s.latestT++;
      s.latestC += i.is_correct ? 1 : 0;
    } else {
      s.earlierT++;
      s.earlierC += i.is_correct ? 1 : 0;
    }
    stats.set(i.topic, s);
  }
  const { rows: chapters } = await db.query(
    "select c.id,c.slug,c.title,s.name subject from prepnest.chapters c join prepnest.subjects s on s.id=c.subject_id where c.slug=any($1::text[])",
    [[...stats.keys()]],
  );
  const ranked = [...stats.entries()]
    .filter(([, s]) => s.total >= 3)
    .map(([slug, s]) => ({ slug, s, accuracy: s.correct / s.total }))
    .filter((t) => t.accuracy < 0.6)
    .sort((x, y) => x.accuracy - y.accuracy || y.s.wrong - x.s.wrong)
    .slice(0, 4);

  // What they've revised since the last mock.
  const chapterIds = ranked.map((t) => chapters.find((c) => c.slug === t.slug)?.id).filter(Boolean);
  const { rows: since } = await db.query(
    `select unnest(chapter_ids) chapter_id,count(*)::int sets,max(accuracy)::float best from prepnest.quiz_attempts
     where user_id=$1 and kind='practice' and status<>'in_progress' and submitted_at>$2 and chapter_ids && $3::uuid[] group by 1`,
    [userId, lastMockAt, chapterIds],
  );
  const { rows: rt } = await db.query(
    `select count(*)::int sets,max(accuracy)::float best from prepnest.quiz_attempts
     where user_id=$1 and kind='practice' and status<>'in_progress' and settings->>'revision'='true' and submitted_at>$2 and ${EXAM_SQL}=$3`,
    [userId, lastMockAt, exam],
  );

  const weak: WeakTopic[] = ranked.map(({ slug, s, accuracy }) => {
    const c = chapters.find((x) => x.slug === slug);
    const p = since.find((x) => x.chapter_id === c?.id);
    const avgSeconds = Math.round(s.secs / s.total);
    const mistake: WeakTopic["mistake"] = s.skipped > s.wrong ? "skipped" : avgSeconds > SLOW_SECONDS && s.wrong <= s.skipped + 1 ? "slow" : "wrong";
    return {
      slug,
      title: c?.title ?? slug,
      chapterId: c?.id ?? null,
      subject: c?.subject ?? "",
      total: s.total,
      correct: s.correct,
      wrong: s.wrong,
      skipped: s.skipped,
      accuracy: Math.round(accuracy * 100),
      avgSeconds,
      mistake,
      trend: s.latestT && s.earlierT ? { earlier: Math.round((100 * s.earlierC) / s.earlierT), latest: Math.round((100 * s.latestC) / s.latestT) } : null,
      practisedSince: { sets: p?.sets ?? 0, best: Math.round(p?.best ?? 0) },
    };
  });

  // Average % per section across the window (kept even after AI mock questions are cleaned up).
  const sectionTotals = new Map<string, { name: string; score: number; max: number }>();
  for (const m of mocks) {
    for (const s of (m.section_scores ?? []) as { key: string; name: string; score: number; max: number }[]) {
      const t = sectionTotals.get(s.key) ?? { name: s.name, score: 0, max: 0 };
      t.score += s.score;
      t.max += s.max;
      sectionTotals.set(s.key, t);
    }
  }
  const sections = [...sectionTotals.entries()].map(([key, t]) => ({ key, name: t.name, pct: t.max ? Math.round((100 * t.score) / t.max) : 0 }));

  return {
    mocksTaken,
    ready,
    lastMockAt,
    mocks: mocks.map((m) => ({ id: m.id as string, title: m.title as string, score: Number(m.score ?? 0), max: Number(m.settings?.max_marks ?? 100), at: m.submitted_at as string })),
    sections,
    weak,
    revisionTest: { sets: rt[0].sets as number, best: Math.round(rt[0].best ?? 0) },
  };
}

/** The learner's wrong or skipped mock questions in the weak topics (to redo them), newest first. */
export async function mockMistakes(userId: string, topics: string[], limit = 20, exam: ExamKey = "prelims") {
  const { rows } = await db.query(
    `select i.prompt,i.passage,i.options,i.correct_answer answer,i.explanation,i.solution_steps steps,i.shortcut,i.difficulty,i.diagram,i.figure,i.topic,i.source_type
     from prepnest.quiz_attempt_items i join prepnest.quiz_attempts a on a.id=i.attempt_id
     where a.user_id=$1 and a.kind in ('mock','ai_mock') and a.status<>'in_progress' and i.topic=any($2::text[])
       and (i.is_correct is not true) and coalesce(a.settings->>'exam','prelims')=$4
     order by a.submitted_at desc, i.position limit $3`,
    [userId, topics, limit, exam],
  );
  // Same question from a retaken mock only once; keep passage sets together.
  const seen = new Set<string>();
  return rows.filter((r) => !seen.has(r.prompt + (r.passage ?? "")) && seen.add(r.prompt + (r.passage ?? ""))).sort((x, y) => (x.passage ?? "").localeCompare(y.passage ?? ""));
}
