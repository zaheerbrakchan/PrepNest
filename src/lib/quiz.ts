import type { PoolClient } from "pg";
import { db } from "@/lib/db";

type MockSection = { key: string; name: string; minutes: number; marks: number; count: number; from: number; to: number };

async function saveTimes(client: PoolClient, attemptId: string, times?: Record<string, number>) {
  if (!times) return;
  for (const [position, seconds] of Object.entries(times)) {
    const value = Math.max(0, Math.min(Math.round(Number(seconds) || 0), 4 * 3600));
    await client.query("update prepnest.quiz_attempt_items set time_spent_seconds=$3 where attempt_id=$1 and position=$2", [attemptId, Number(position), value]);
  }
}

/**
 * Mock tests are separately timed per section. If a section's time ran out while the learner was away,
 * move on to the next section (or submit after the last one), exactly as the real exam would.
 */
export async function syncMock(userId: string, attemptId: string) {
  const { rows } = await db.query("select * from prepnest.quiz_attempts where id=$1 and user_id=$2", [attemptId, userId]);
  const a = rows[0];
  if (!a || a.kind === "practice" || a.status !== "in_progress") return a;
  const sections = (a.settings.sections ?? []) as MockSection[];
  let current = a.current_section as number;
  let deadline = new Date(a.deadline_at).getTime();
  const now = Date.now();
  while (now > deadline && current < sections.length - 1) {
    current += 1;
    deadline += sections[current].minutes * 60_000;
  }
  if (current !== a.current_section) {
    await db.query(
      "update prepnest.quiz_attempts set current_section=$3,deadline_at=to_timestamp($4::double precision/1000) where id=$1 and user_id=$2 and status='in_progress' and current_section=$5",
      [attemptId, userId, current, deadline, a.current_section],
    );
  }
  if (now > deadline) return submitAttempt(userId, attemptId);
  return { ...a, current_section: current, deadline_at: new Date(deadline).toISOString() };
}

/** Learner finished a section early (or its time ended): save times and open the next section, or submit after the last. */
export async function advanceSection(userId: string, attemptId: string, from: number, times?: Record<string, number>) {
  const client = await db.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query("select * from prepnest.quiz_attempts where id=$1 and user_id=$2 for update", [attemptId, userId]);
    const a = rows[0];
    if (!a || a.kind === "practice") throw new Error("Attempt unavailable");
    await saveTimes(client, attemptId, times);
    const sections = (a.settings.sections ?? []) as MockSection[];
    // Only move on from the section the learner was actually in (protects against double clicks and timer races).
    if (a.status !== "in_progress" || a.current_section !== from) {
      await client.query("commit");
      return { status: a.status as string };
    }
    if (from >= sections.length - 1) {
      await client.query("commit");
      const done = await submitAttempt(userId, attemptId);
      return { status: done.status as string };
    }
    await client.query(
      "update prepnest.quiz_attempts set current_section=$2,deadline_at=now()+($3::text||' minutes')::interval where id=$1",
      [attemptId, from + 1, sections[from + 1].minutes],
    );
    await client.query("commit");
    return { status: "in_progress" };
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function submitAttempt(userId: string, attemptId: string, times?: Record<string, number>) {
  const client = await db.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query("select * from prepnest.quiz_attempts where id=$1 and user_id=$2 for update", [attemptId, userId]);
    const a = rows[0];
    if (!a) throw new Error("Attempt unavailable");
    if (a.status !== "in_progress") {
      await client.query("commit");
      return a;
    }
    await saveTimes(client, attemptId, times);
    await client.query("update prepnest.quiz_attempt_items set is_correct=(user_answer is not null and user_answer=correct_answer) where attempt_id=$1", [attemptId]);
    // Each question carries its own marks (1 in practice; in mocks, section marks ÷ questions). A wrong answer loses penalty × marks.
    const penalty = Number(a.settings.negative_fraction ?? a.settings.negative_marking ?? 0);
    const { rows: stats } = await client.query(
      `select coalesce(section,'') section,count(*)::int total,count(*) filter(where is_correct)::int correct,
        count(*) filter(where user_answer is not null and not is_correct)::int incorrect,
        count(*) filter(where user_answer is null)::int unanswered,
        coalesce(sum(marks),0)::float max_marks,
        coalesce(sum(case when is_correct then marks when user_answer is not null then -marks*$2::numeric else 0 end),0)::float score
       from prepnest.quiz_attempt_items where attempt_id=$1 group by 1`,
      [attemptId, penalty],
    );
    const sum = (k: "total" | "correct" | "incorrect" | "unanswered" | "max_marks" | "score") => stats.reduce((n, r) => n + Number(r[k]), 0);
    const s = { correct: sum("correct"), incorrect: sum("incorrect"), unanswered: sum("unanswered"), score: Math.round(sum("score") * 100) / 100 };
    const sectionScores =
      a.kind === "practice"
        ? null
        : ((a.settings.parts ?? a.settings.sections ?? []) as MockSection[]).map((def) => {
            const r = stats.find((x) => x.section === def.key);
            return {
              key: def.key,
              name: def.name,
              total: r?.total ?? 0,
              correct: r?.correct ?? 0,
              incorrect: r?.incorrect ?? 0,
              unanswered: r?.unanswered ?? 0,
              max: Math.round((r?.max_marks ?? 0) * 100) / 100,
              score: Math.round((r?.score ?? 0) * 100) / 100,
            };
          });
    const deadline = a.deadline_at ? new Date(a.deadline_at).getTime() : Date.now();
    const duration = Math.max(0, Math.floor((Math.min(Date.now(), deadline) - new Date(a.started_at).getTime()) / 1000));
    const attempted = s.correct + s.incorrect;
    const { rows: out } = await client.query(
      `update prepnest.quiz_attempts set status=case when now()>deadline_at then 'expired' else 'submitted' end,submitted_at=now(),
        score=$2::numeric,correct_count=$3::int,incorrect_count=$4::int,unanswered_count=$5::int,accuracy=case when $6::int=0 then 0 else round(100.0*$3::int/$6::int,2) end,duration_seconds=$7::int,section_scores=$8::jsonb
       where id=$1 returning *`,
      [attemptId, s.score, s.correct, s.incorrect, s.unanswered, attempted, duration, sectionScores ? JSON.stringify(sectionScores) : null],
    );
    await client.query("commit");
    return out[0];
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}

export async function quizSession(userId: string, attemptId: string) {
  const { rows } = await db.query(
    "select id,title,status,started_at,deadline_at,settings,kind,current_section from prepnest.quiz_attempts where id=$1 and user_id=$2",
    [attemptId, userId],
  );
  let a = rows[0];
  if (!a) throw new Error("Attempt unavailable");
  if (a.status !== "in_progress") throw new Error("Attempt is already submitted");
  if (a.kind !== "practice") {
    const synced = await syncMock(userId, attemptId);
    if (synced.status !== "in_progress") return { expired: true };
    a = { ...a, current_section: synced.current_section, deadline_at: synced.deadline_at };
  } else if (a.deadline_at && Date.now() > new Date(a.deadline_at).getTime()) {
    await submitAttempt(userId, attemptId);
    return { expired: true };
  }
  // In a mock only the current section is visible: finished sections are closed, later ones not yet open.
  const section = a.kind !== "practice" ? (a.settings.sections as MockSection[])[a.current_section] : null;
  const { rows: items } = await db.query(
    `select position,section,prompt,passage,figure,options,difficulty,user_answer,marked_for_review,time_spent_seconds from prepnest.quiz_attempt_items
     where attempt_id=$1 and ($2::text is null or $2='all' or section=$2) order by position`,
    [attemptId, section?.key ?? null],
  );
  return { ...a, items };
}

/**
 * Starts a practice set from questions that live only inside this attempt: AI-made questions (never added to the
 * question bank), or a learner's own mock mistakes to redo.
 */
export async function startPreparedAttempt(
  userId: string,
  meta: { title: string; chapterIds: string[]; minutes: number; settings: Record<string, unknown>; ai?: boolean },
  questions: {
    prompt: string;
    passage?: string | null;
    options: (string | { id: string; text: string })[];
    answer: string;
    explanation: string;
    steps: string[];
    shortcut?: string | null;
    difficulty: string;
    diagram?: unknown;
    figure?: unknown;
    topic: string;
    source_type?: string;
  }[],
) {
  const ai = meta.ai ?? true;
  const items = questions.map((q, i) => ({
    position: i + 1,
    prompt: q.prompt,
    passage: q.passage || null,
    options: q.options.map((o, k) => (typeof o === "string" ? { id: "ABCDE"[k], text: o } : o)),
    correct_answer: q.answer,
    explanation: q.explanation,
    solution_steps: q.steps,
    shortcut: q.shortcut || null,
    difficulty: q.difficulty,
    source_type: q.source_type ?? (ai ? "ai_generated" : "practice"),
    diagram: q.diagram ?? null,
    figure: q.figure ?? null,
    topic: q.topic,
  }));
  const client = await db.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query(
      "insert into prepnest.quiz_attempts(user_id,title,chapter_ids,settings,deadline_at) values($1,$2,$3,$4::jsonb,now()+($5::text||' minutes')::interval) returning id",
      [userId, meta.title, meta.chapterIds, JSON.stringify({ ...meta.settings, ...(ai ? { ai: true } : {}), question_count: items.length, time_limit_minutes: meta.minutes }), meta.minutes],
    );
    await client.query(
      `insert into prepnest.quiz_attempt_items(attempt_id,position,prompt,passage,options,correct_answer,explanation,solution_steps,shortcut,difficulty,source_type,diagram,figure,topic)
       select $1,x.position,x.prompt,x.passage,x.options,x.correct_answer,x.explanation,x.solution_steps,x.shortcut,x.difficulty,x.source_type,x.diagram,x.figure,x.topic
       from jsonb_to_recordset($2::jsonb) as x(position int,prompt text,passage text,options jsonb,correct_answer text,explanation text,solution_steps jsonb,shortcut text,difficulty text,source_type text,diagram jsonb,figure jsonb,topic text)`,
      [rows[0].id, JSON.stringify(items)],
    );
    await client.query("commit");
    return { id: rows[0].id as string };
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function startAttempt(userId: string, chapterIds: string[], settings: Record<string, unknown>) {
  if (!chapterIds.length) throw new Error("Select at least one chapter");
  const count = Math.min(Math.max(Number(settings.question_count) || 10, 1), 100);
  const minutes = Math.min(Math.max(Number(settings.time_limit_minutes) || 15, 1), 240);
  const difficulty = String(settings.difficulty || "mixed");
  const source = String(settings.source_type || "mixed");
  const mistakesFirst = settings.focus === "mistakes";
  // Questions this learner has not seen come first, then the rest in random order.
  // In revision ("mistakes" focus), questions they got wrong before come first of all.
  const { rows: questions } = await db.query(
    `select q.id,q.seed_key,q.prompt,q.passage,q.options,q.correct_answer,q.explanation,q.solution_steps,q.shortcut,q.difficulty,q.source_type,q.diagram,q.figure
     from prepnest.questions q
     join prepnest.chapters c on c.id=q.chapter_id join prepnest.subjects s on s.id=c.subject_id
     left join lateral (
       select count(*)::int seen,count(*) filter(where i.user_answer is not null and i.is_correct is false)::int wrong
       from prepnest.quiz_attempt_items i join prepnest.quiz_attempts a on a.id=i.attempt_id
       where i.question_id=q.id and a.user_id=$5
     ) h on true
     where q.chapter_id=any($1::uuid[]) and q.published and c.published and s.published
       and ($2='mixed' or q.difficulty=$2) and (($3='mixed' and q.source_type<>'pyq') or q.source_type=$3)
     order by case when $6::boolean and h.wrong>0 then 0 else 1 end, h.seen, random() limit $4`,
    [chapterIds, difficulty, source, count, userId, mistakesFirst],
  );
  if (!questions.length) throw new Error("No questions match these settings yet. Try 'Mixed' difficulty.");
  // Keep passage-based sets together and roughly easy → hard, like a real paper.
  const rank: Record<string, number> = { easy: 0, medium: 1, hard: 2 };
  // Previous-year sets keep the order they were asked in.
  if (source === "pyq") questions.sort((x, y) => String(x.seed_key).localeCompare(String(y.seed_key)));
  else questions.sort((x, y) => (x.passage ?? "").localeCompare(y.passage ?? "") || rank[x.difficulty] - rank[y.difficulty]);
  const client = await db.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query(
      "insert into prepnest.quiz_attempts(user_id,title,chapter_ids,settings,deadline_at) values($1,$2,$3,$4::jsonb,now()+($5::text||' minutes')::interval) returning id",
      [userId, String(settings.title || "Practice set"), chapterIds, JSON.stringify({ ...settings, question_count: questions.length, time_limit_minutes: minutes }), minutes],
    );
    const attempt = rows[0];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      await client.query(
        `insert into prepnest.quiz_attempt_items(attempt_id,question_id,position,prompt,passage,options,correct_answer,explanation,solution_steps,shortcut,difficulty,source_type,diagram,figure)
         values($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9::jsonb,$10,$11,$12,$13::jsonb,$14::jsonb)`,
        [attempt.id, q.id, i + 1, q.prompt, q.passage, JSON.stringify(q.options), q.correct_answer, q.explanation, JSON.stringify(q.solution_steps), q.shortcut, q.difficulty, q.source_type, q.diagram ? JSON.stringify(q.diagram) : null, q.figure ? JSON.stringify(q.figure) : null],
      );
    }
    await client.query("commit");
    return { id: attempt.id };
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}
