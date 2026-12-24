import { db } from "@/lib/db";
import { AiError, aiEnabled, generateMockQuestions, reserveAi, type MockTopicAsk } from "@/lib/ai";
import { diagramFor, figureFor } from "@/lib/diagram";
import { EXAMS, NEGATIVE_FRACTION, expandBlueprint, type ExamKey, type Slot } from "@/lib/mock-plan";
import type { Lesson } from "@/lib/content";

type Option = { id: string; text: string };
export type MockQuestion = {
  topic: string;
  prompt: string;
  passage?: string | null;
  options: (string | Option)[];
  answer: string;
  explanation: string;
  steps: string[];
  shortcut?: string | null;
  difficulty: string;
  diagram?: unknown;
  figure?: unknown;
  question_id?: string | null;
  source_type?: string;
};
export type MockPaper = { sections: { key: string; questions: MockQuestion[] }[] };

const AI_MOCKS_PER_DAY = Number(process.env.PREPNEST_AI_MOCKS_PER_DAY || 2);
/** Solutions of AI mocks are kept this long; after that only the score summary stays (keeps the database small). */
export const AI_MOCK_KEEP_DAYS = 14;
export const AI_KEEP_DAYS = AI_MOCK_KEEP_DAYS;

/** Mock tests open once every topic of that stage's syllabus is marked complete. The admin can always open them (to check them). */
export async function mockUnlock(userId: string, role: string, exam: ExamKey = "prelims") {
  const { rows } = await db.query(
    `select count(*)::int total,count(p.chapter_id) filter(where p.status='completed')::int done
     from prepnest.chapters c join prepnest.subjects s on s.id=c.subject_id
     left join prepnest.chapter_progress p on p.chapter_id=c.id and p.user_id=$1
     where c.published and s.published and s.track=$2`,
    [userId, exam],
  );
  const { total, done } = rows[0] as { total: number; done: number };
  const open = Boolean(EXAMS[exam].openMocks);
  return { total, done, unlocked: role === "admin" || open || (total > 0 && done >= total), syllabusDone: total > 0 && done >= total, open };
}

export async function listMocks(userId: string, exam: ExamKey = "prelims") {
  const [{ rows: mocks }, { rows: aiMocks }] = await Promise.all([
    db.query(
      `select m.id,m.title,
         (select count(*)::int from prepnest.quiz_attempts a where a.mock_id=m.id and a.user_id=$1 and a.status<>'in_progress') attempts,
         (select max(a.score)::float from prepnest.quiz_attempts a where a.mock_id=m.id and a.user_id=$1 and a.status<>'in_progress') best,
         (select a.id from prepnest.quiz_attempts a where a.mock_id=m.id and a.user_id=$1 and a.status='in_progress' order by a.started_at desc limit 1) resume_id,
         (select a.id from prepnest.quiz_attempts a where a.mock_id=m.id and a.user_id=$1 and a.status<>'in_progress' order by a.submitted_at desc limit 1) last_id
       from prepnest.mock_tests m where m.published and m.exam=$2 order by m.position,m.title`,
      [userId, exam],
    ),
    db.query(
      "select id,title,status,score::float,submitted_at from prepnest.quiz_attempts where user_id=$1 and kind='ai_mock' and coalesce(settings->>'exam','prelims')=$2 order by started_at desc limit 6",
      [userId, exam],
    ),
  ]);
  return {
    mocks: mocks as { id: string; title: string; attempts: number; best: number | null; resume_id: string | null; last_id: string | null }[],
    aiMocks: aiMocks as { id: string; title: string; status: string; score: number | null; submitted_at: string | null }[],
  };
}

function options(raw: (string | Option)[]): Option[] {
  return raw.map((o, i) => (typeof o === "string" ? { id: String.fromCharCode(65 + i), text: o } : o));
}

/** Creates the attempt for a full paper: 3 separately timed sections, marks per question as in the official pattern. */
export async function startMockAttempt(
  userId: string,
  paper: MockPaper,
  meta: { title: string; kind: "mock" | "ai_mock" | "section"; exam: ExamKey; mockId?: string | null; sourceType: string; only?: string; bank?: boolean },
) {
  const sections: { key: string; name: string; minutes: number; marks: number; count: number; from: number; to: number }[] = [];
  const items: Record<string, unknown>[] = [];
  for (const def of EXAMS[meta.exam].sections.filter((d) => !meta.only || d.key === meta.only)) {
    const questions = paper.sections.find((s) => s.key === def.key)?.questions ?? [];
    if (!questions.length) throw new Error(`The paper has no ${def.name} questions.`);
    const from = items.length + 1;
    const marks = def.marks / questions.length;
    for (const q of questions) {
      items.push({
        question_id: q.question_id ?? null,
        position: items.length + 1,
        prompt: q.prompt,
        passage: q.passage || null,
        options: options(q.options),
        correct_answer: q.answer,
        explanation: q.explanation,
        solution_steps: q.steps,
        shortcut: q.shortcut || null,
        difficulty: q.difficulty,
        source_type: q.source_type ?? meta.sourceType,
        diagram: diagramFor(q.topic, q.diagram),
        figure: figureFor(q.topic, q.figure),
        section: def.key,
        marks,
        topic: q.topic,
      });
    }
    sections.push({ key: def.key, name: def.name, minutes: def.minutes, marks: def.marks, count: questions.length, from, to: items.length });
  }
  // A combined paper (Ladakh Paper-I) has one timer for everything: one open "section" holding all questions,
  // with the real sections kept as "parts" for navigation and the section-wise score.
  const combined = meta.only ? undefined : EXAMS[meta.exam].combinedMinutes;
  const timed = combined
    ? [{ key: "all", name: EXAMS[meta.exam].name, minutes: combined, marks: sections.reduce((n, s) => n + s.marks, 0), count: items.length, from: 1, to: items.length }]
    : sections;
  const settings = {
    mock: true,
    exam: meta.exam,
    sections: timed,
    ...(combined ? { parts: sections } : {}),
    ...(meta.only ? { section_test: meta.only } : {}),
    ...(meta.bank ? { bank: true } : {}),
    negative_fraction: EXAMS[meta.exam].negative ?? NEGATIVE_FRACTION,
    question_count: items.length,
    max_marks: sections.reduce((n, s) => n + s.marks, 0),
    time_limit_minutes: timed.reduce((n, s) => n + s.minutes, 0),
  };
  const client = await db.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query(
      `insert into prepnest.quiz_attempts(user_id,title,chapter_ids,settings,deadline_at,kind,mock_id,current_section)
       values($1,$2,'{}',$3::jsonb,now()+($4::text||' minutes')::interval,$5,$6,0) returning id`,
      [userId, meta.title, JSON.stringify(settings), timed[0].minutes, meta.kind, meta.mockId ?? null],
    );
    const id = rows[0].id as string;
    // One statement for the whole paper (fast on a remote database).
    await client.query(
      `insert into prepnest.quiz_attempt_items(attempt_id,question_id,position,prompt,passage,options,correct_answer,explanation,solution_steps,shortcut,difficulty,source_type,diagram,figure,section,marks,topic)
       select $1,x.question_id,x.position,x.prompt,x.passage,x.options,x.correct_answer,x.explanation,x.solution_steps,x.shortcut,x.difficulty,x.source_type,x.diagram,x.figure,x.section,x.marks,x.topic
       from jsonb_to_recordset($2::jsonb) as x(question_id uuid,position int,prompt text,passage text,options jsonb,correct_answer text,explanation text,
         solution_steps jsonb,shortcut text,difficulty text,source_type text,diagram jsonb,figure jsonb,section text,marks numeric,topic text)`,
      [id, JSON.stringify(items)],
    );
    await client.query("commit");
    return { id };
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function startDefaultMock(userId: string, mockId: string) {
  const { rows } = await db.query("select id,title,paper,exam from prepnest.mock_tests where id=$1 and published", [mockId]);
  const m = rows[0];
  if (!m) throw new Error("Mock test not found");
  return startMockAttempt(userId, m.paper as MockPaper, { title: m.title, kind: "mock", exam: m.exam as ExamKey, mockId: m.id, sourceType: "mock" });
}

/** Removes the questions of old AI mocks and AI practice sets (their scores stay). AI content is for learning only, not kept. */
export async function pruneAiAttempts() {
  await db.query(
    `delete from prepnest.quiz_attempt_items i using prepnest.quiz_attempts a
     where a.id=i.attempt_id and (a.kind='ai_mock' or a.settings->>'ai'='true') and a.status<>'in_progress'
       and a.submitted_at < now() - ($1::text||' days')::interval`,
    [AI_MOCK_KEEP_DAYS],
  );
}

type BankRow = {
  id: string;
  prompt: string;
  passage: string | null;
  options: Option[];
  answer: string;
  explanation: string;
  steps: string[];
  shortcut: string | null;
  difficulty: string;
  diagram: unknown;
  figure: unknown;
  source_type: string;
  seen: number;
};

/** Verified questions from the bank (ones this learner has not seen first). Sets are taken whole, passage by passage. */
async function bankPick(userId: string, topic: string, count: number, set: boolean, used: Set<string>, fallback = true): Promise<MockQuestion[]> {
  const { rows } = await db.query(
    `select q.id,q.prompt,q.passage,q.options,q.correct_answer answer,q.explanation,q.solution_steps steps,q.shortcut,q.difficulty,q.diagram,q.figure,q.source_type,coalesce(h.seen,0) seen
     from prepnest.questions q join prepnest.chapters c on c.id=q.chapter_id
     left join lateral (
       select count(*)::int seen from prepnest.quiz_attempt_items i join prepnest.quiz_attempts a on a.id=i.attempt_id
       where i.question_id=q.id and a.user_id=$2
     ) h on true
     where c.slug=$1 and q.published and q.source_type<>'pyq' and ((q.passage is not null)=$3::boolean)
     order by h.seen, random()`,
    [topic, userId, set],
  );
  const free = (rows as BankRow[]).filter((r) => !used.has(r.id));
  let picked: BankRow[];
  if (!set) picked = free.slice(0, count);
  else {
    const groups = new Map<string, BankRow[]>();
    for (const r of free) groups.set(r.passage!, [...(groups.get(r.passage!) ?? []), r]);
    const ordered = [...groups.values()].sort((x, y) => x.reduce((n, r) => n + r.seen, 0) / x.length - y.reduce((n, r) => n + r.seen, 0) / y.length);
    picked = [];
    for (const g of ordered) {
      if (picked.length >= count) break;
      picked.push(...g.slice(0, count - picked.length));
    }
  }
  picked.forEach((r) => used.add(r.id));
  const out: MockQuestion[] = picked.map((r) => ({ ...r, topic, question_id: r.id }));
  // Some topics only have passage sets (or only single questions): fill the slot from the other kind.
  if (fallback && out.length < count) out.push(...(await bankPick(userId, topic, count - out.length, !set, used, false)));
  return out;
}

/**
 * A new paper built only from the checked question bank (topic questions and extra practice questions),
 * laid out by the exam blueprint, questions this learner has not seen first. Works without the tutor.
 * With `only`, builds a single timed section (a section test).
 */
async function buildBankPaper(userId: string, exam: ExamKey, only?: string): Promise<MockPaper> {
  const plan: Record<string, Slot[]> = exam === "prelims" ? expandBlueprint() : EXAMS[exam].blueprint;
  const used = new Set<string>();
  const paper: MockPaper = { sections: [] };
  for (const def of EXAMS[exam].sections) {
    if (only && def.key !== only) continue;
    const questions: MockQuestion[] = [];
    for (const slot of plan[def.key] ?? []) questions.push(...(await bankPick(userId, slot.topic, slot.count, Boolean(slot.set), used)));
    if (questions.length < def.questions * 0.8) throw new Error(`Not enough ${def.name} questions in the bank yet to build a paper.`);
    paper.sections.push({ key: def.key, questions });
  }
  return paper;
}

/** Starts a bank-built full mock, or a section test when `section` is given. */
export async function startBankMock(userId: string, exam: ExamKey, section?: string) {
  const def = section ? EXAMS[exam].sections.find((d) => d.key === section) : undefined;
  if (section && !def) throw new Error("Unknown section");
  if (section && EXAMS[exam].combinedMinutes) throw new Error("This paper has one timer for all sections, so there are no section tests.");
  const { rows } = await db.query(
    `select count(*)::int n from prepnest.quiz_attempts where user_id=$1 and mock_id is null and coalesce(settings->>'exam','prelims')=$2
       and settings->>'bank'='true' and ${section ? "kind='section' and settings->>'section_test'=$3" : "kind='mock' and $3::text is null"}`,
    [userId, exam, section ?? null],
  );
  const n = rows[0].n + 1;
  const paper = await buildBankPaper(userId, exam, section);
  const attempt = await startMockAttempt(userId, paper, {
    title: def ? `${def.name} · Section test ${n}` : `Practice ${EXAMS[exam].name} Mock ${n}`,
    kind: section ? "section" : "mock",
    exam,
    sourceType: "mock",
    only: section,
    bank: true,
  });
  return attempt;
}

/** The learner's recent bank-built mocks and section tests. */
export async function listBankPapers(userId: string, exam: ExamKey) {
  const { rows } = await db.query(
    `select id,title,kind,status,score::float,(settings->>'max_marks')::float max,submitted_at from prepnest.quiz_attempts
     where user_id=$1 and settings->>'bank'='true' and coalesce(settings->>'exam','prelims')=$2 order by started_at desc limit 8`,
    [userId, exam],
  );
  return rows as { id: string; title: string; kind: string; status: string; score: number | null; max: number | null; submitted_at: string | null }[];
}

/**
 * A fresh full-length paper written by the AI, block by block, all at the same time.
 * Puzzle/seating sets come from the verified bank, and any block the AI fails to write is filled from the bank too.
 * Nothing here is saved to the question bank.
 */
async function buildAiPaper(userId: string, exam: ExamKey) {
  const { sections: SECTIONS, bankOnly: BANK_ONLY } = EXAMS[exam];
  const plan: Record<string, Slot[]> = exam === "prelims" ? expandBlueprint() : EXAMS[exam].blueprint;
  const { rows: chapters } = await db.query("select slug,title,lesson from prepnest.chapters where published");
  const info = new Map(
    chapters.map((c) => {
      const l = c.lesson as Lesson;
      return [c.slug as string, { title: c.title as string, notes: [l.what_is_it?.[0], ...(l.question_patterns ?? []).map((p) => p.name)].filter(Boolean).join(" | ") }];
    }),
  );
  const ask = (s: Slot): MockTopicAsk => ({ slug: s.topic, title: info.get(s.topic)?.title ?? s.topic, notes: info.get(s.topic)?.notes ?? "", count: s.count });

  // Group the slots into AI blocks: every set on its own, standalone questions in blocks of about 10.
  type Block = { section: string; slots: Slot[]; set: boolean };
  const blocks: Block[] = [];
  for (const def of SECTIONS) {
    let open: Block | null = null;
    for (const slot of plan[def.key]) {
      if (BANK_ONLY.includes(slot.topic)) continue;
      if (slot.set) blocks.push({ section: def.key, slots: [slot], set: true });
      else {
        if (!open || open.slots.reduce((n, s) => n + s.count, 0) + slot.count > 10) blocks.push((open = { section: def.key, slots: [], set: false }));
        open.slots.push(slot);
      }
    }
  }
  const settled = await Promise.allSettled(blocks.map((b) => generateMockQuestions(SECTIONS.find((d) => d.key === b.section)!.name, b.slots.map(ask), b.set)));
  if (blocks.length && settled.every((r) => r.status === "rejected")) throw (settled[0] as PromiseRejectedResult).reason;

  // Pool the AI questions per topic, then lay the paper out in blueprint order.
  const pool = new Map<string, MockQuestion[]>();
  settled.forEach((r, i) => {
    if (r.status !== "fulfilled" || !r.value) return;
    const key = (topic: string) => `${blocks[i].set ? "set:" : ""}${topic}`;
    for (const q of r.value) pool.set(key(q.topic), [...(pool.get(key(q.topic)) ?? []), { ...q, source_type: "ai_generated" }]);
  });
  const used = new Set<string>();
  let fromBank = 0;
  const paper: MockPaper = { sections: [] };
  for (const def of SECTIONS) {
    const questions: MockQuestion[] = [];
    for (const slot of plan[def.key]) {
      const key = `${slot.set ? "set:" : ""}${slot.topic}`;
      const ai = BANK_ONLY.includes(slot.topic) ? [] : (pool.get(key) ?? []).splice(0, slot.count);
      const missing = slot.count - ai.length;
      // A half-written set is not usable; replace the whole set from the bank.
      const keep = slot.set && missing > 0 ? [] : ai;
      const extra = slot.count - keep.length > 0 ? await bankPick(userId, slot.topic, slot.count - keep.length, Boolean(slot.set), used) : [];
      fromBank += extra.length;
      questions.push(...keep, ...extra);
    }
    paper.sections.push({ key: def.key, questions });
  }
  return { paper, fromBank };
}

export async function startAiMock(userId: string, exam: ExamKey = "prelims") {
  if (!aiEnabled()) throw new AiError("Fresh mock tests switch on soon.", 503);
  const { rows } = await db.query(
    "select count(*) filter(where created_at > now() - interval '1 day')::int today,count(*)::int ever from prepnest.ai_explanations where user_id=$1 and kind='mock'",
    [userId],
  );
  if (rows[0].today >= AI_MOCKS_PER_DAY) throw new AiError(`You can create ${AI_MOCKS_PER_DAY} fresh mock tests a day. Try again tomorrow, or retake a saved mock.`, 429);
  // Counted before the AI is asked; the record is filled in once the paper exists.
  const usageId = await reserveAi(userId, "mock", "pending");
  await pruneAiAttempts();
  const { paper, fromBank } = await buildAiPaper(userId, exam);
  const n = rows[0].ever + 1;
  const attempt = await startMockAttempt(userId, paper, {
    title: `Fresh ${exam === "prelims" ? "" : `${EXAMS[exam].name} `}Mock Test ${n}`,
    kind: "ai_mock",
    exam,
    sourceType: "ai_generated",
  });
  await db.query("update prepnest.ai_explanations set ref=$2,response=$3 where id=$1", [
    usageId,
    attempt.id,
    `Fresh mock ${n}: ${paper.sections.reduce((t, s) => t + s.questions.length, 0)} questions (${fromBank} from the question bank)`,
  ]);
  return attempt;
}
