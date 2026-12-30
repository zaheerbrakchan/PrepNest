import { createHash } from "node:crypto";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import type { Pool, PoolClient } from "pg";

// Shape of the files in src/content/*.json (checked by scripts/validate-content.mjs).
export type Lesson = {
  what_is_it?: string[];
  real_life?: string;
  key_concepts?: { title: string; body: string; example?: string; diagram?: unknown }[];
  shortcuts?: { title: string; trick: string; why?: string; example: string; diagram?: unknown }[];
  question_patterns?: { name: string; how_to_spot: string; approach: string }[];
  common_mistakes?: string[];
  speed_tips?: string[];
  remember?: string[];
  // Older admin-authored lessons used this shape.
  intro?: string;
  sections?: { heading?: string; body?: string; items?: string[] }[];
};
type ContentQuestion = {
  id: string;
  passage?: string;
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
  steps: string[];
  shortcut?: string;
  difficulty: string;
  diagram?: unknown;
  figure?: unknown;
};
export type WritingTask = {
  id: string;
  kind: string;
  prompt: string;
  passage?: string;
  word_limit: number;
  minutes: number;
  marks: number;
  model_answer: string;
  points: string[];
  exam_label?: string | null;
};
type ContentTopic = {
  slug: string;
  title: string;
  tagline: string;
  position: number;
  estimated_minutes: number;
  importance: string;
  lesson: Lesson;
  examples: { prompt: string; steps: string[]; answer: string; shortcut?: string; difficulty: string; diagram?: unknown; options?: string[]; correct?: string }[];
  questions?: ContentQuestion[];
  tasks?: WritingTask[];
};
type ContentFile = {
  subject: { slug: string; name: string; description: string; icon?: string; color?: string; position?: number; track?: string; kind?: string };
  topics: ContentTopic[];
};

const LETTERS = ["A", "B", "C", "D", "E"];

function readContent() {
  const dir = path.join(process.cwd(), "src", "content");
  if (!existsSync(dir)) return { files: [] as ContentFile[], hash: "" };
  const names = readdirSync(dir).filter((n) => n.endsWith(".json")).sort();
  const hash = createHash("sha256");
  const files: ContentFile[] = [];
  for (const name of names) {
    const raw = readFileSync(path.join(dir, name), "utf8");
    hash.update(name).update(raw);
    try {
      files.push(JSON.parse(raw));
    } catch (e) {
      console.error(`[prepnest] Skipping invalid content file ${name}:`, e);
    }
  }
  return { files, hash: hash.digest("hex") };
}

/** Loads src/content into the database. Runs only when the files change; never deletes learner data. */
export async function seedContent(db: Pool) {
  const { files, hash } = readContent();
  if (!files.length) return;
  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtext('prepnest-content-seed'))");
    const { rows } = await client.query("select value from prepnest.app_meta where key='content_hash'");
    if (rows[0]?.value === hash) {
      await client.query("commit");
      return;
    }
    for (const file of files) {
      const s = file.subject;
      const { rows: subj } = await client.query(
        `insert into prepnest.subjects(name,slug,description,icon,color,position,track,kind) values($1,$2,$3,$4,$5,$6,$7,$8)
         on conflict(slug) do update set name=excluded.name,description=excluded.description,icon=excluded.icon,color=excluded.color,position=excluded.position,
           track=excluded.track,kind=excluded.kind
         returning id`,
        [s.name, s.slug, s.description, s.icon ?? null, s.color ?? "peach", s.position ?? 0, s.track ?? "prelims", s.kind ?? "mcq"],
      );
      const subjectId = subj[0].id;
      for (const t of file.topics) {
        const { rows: ch } = await client.query(
          `insert into prepnest.chapters(subject_id,title,slug,description,day_number,estimated_minutes,position,lesson,importance)
           values($1,$2,$3,$4,$5,$6,$5,$7::jsonb,$8)
           on conflict(subject_id,slug) do update set title=excluded.title,description=excluded.description,day_number=excluded.day_number,
             estimated_minutes=excluded.estimated_minutes,position=excluded.position,lesson=excluded.lesson,importance=excluded.importance
           returning id`,
          [subjectId, t.title, t.slug, t.tagline, t.position, t.estimated_minutes, JSON.stringify(t.lesson), t.importance],
        );
        const chapterId = ch[0].id;
        // One statement per topic for examples, questions and writing tasks (fast on a remote database).
        const examples = t.examples.map((e, i) => ({
          prompt: e.prompt, steps: e.steps, answer: e.answer, shortcut: e.shortcut ?? null, position: i + 1, difficulty: e.difficulty,
          seed_key: `${s.slug}/${t.slug}/ex-${i + 1}`, diagram: e.diagram ?? null,
          options: e.options ? e.options.map((text, j) => ({ id: LETTERS[j], text })) : null, correct_answer: e.correct ?? null,
        }));
        await client.query(
          `insert into prepnest.solved_examples(chapter_id,prompt,steps,answer,shortcut,position,difficulty,seed_key,diagram,options,correct_answer)
           select $1,x.prompt,x.steps,x.answer,x.shortcut,x.position,x.difficulty,x.seed_key,x.diagram,x.options,x.correct_answer
           from jsonb_to_recordset($2::jsonb) as x(prompt text,steps jsonb,answer text,shortcut text,position int,difficulty text,seed_key text,diagram jsonb,options jsonb,correct_answer text)
           on conflict(seed_key) do update set prompt=excluded.prompt,steps=excluded.steps,answer=excluded.answer,shortcut=excluded.shortcut,position=excluded.position,difficulty=excluded.difficulty,diagram=excluded.diagram,options=excluded.options,correct_answer=excluded.correct_answer`,
          [chapterId, JSON.stringify(examples)],
        );
        const questions = (t.questions ?? []).map((q) => ({
          prompt: q.prompt, passage: q.passage ?? null, options: q.options.map((text, i) => ({ id: LETTERS[i], text })), answer: q.answer,
          explanation: q.explanation, steps: q.steps, shortcut: q.shortcut ?? null, difficulty: q.difficulty, seed_key: q.id,
          diagram: q.diagram ?? null, figure: q.figure ?? null,
        }));
        if (questions.length) {
          await client.query(
            `insert into prepnest.questions(chapter_id,prompt,passage,options,correct_answer,explanation,solution_steps,shortcut,difficulty,source_type,seed_key,diagram,figure)
             select $1,x.prompt,x.passage,x.options,x.answer,x.explanation,x.steps,x.shortcut,x.difficulty,'practice',x.seed_key,x.diagram,x.figure
             from jsonb_to_recordset($2::jsonb) as x(prompt text,passage text,options jsonb,answer text,explanation text,steps jsonb,shortcut text,difficulty text,seed_key text,diagram jsonb,figure jsonb)
             on conflict(seed_key) do update set prompt=excluded.prompt,passage=excluded.passage,options=excluded.options,correct_answer=excluded.correct_answer,
               explanation=excluded.explanation,solution_steps=excluded.solution_steps,shortcut=excluded.shortcut,difficulty=excluded.difficulty,diagram=excluded.diagram,figure=excluded.figure`,
            [chapterId, JSON.stringify(questions)],
          );
        }
        if (t.tasks?.length) await upsertTasks(client, t.tasks.map((k, i) => ({ ...k, chapter_id: chapterId, mock_no: null, position: i + 1 })), s.track ?? "prelims");
      }
    }
    await client.query(
      "insert into prepnest.app_meta(key,value) values('content_hash',$1) on conflict(key) do update set value=excluded.value,updated_at=now()",
      [hash],
    );
    await client.query("commit");
    console.log(`[prepnest] Content loaded from ${files.length} file(s).`);
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

type MockFile = { section: string; mocks: { mock: number; questions?: Record<string, unknown>[]; tasks?: WritingTask[] }[] };

/** Writing tasks; `exam` keeps each exam's descriptive mock papers apart (J&K Mains, RBI Paper II). */
async function upsertTasks(client: PoolClient, tasks: (WritingTask & { chapter_id: string | null; mock_no: number | null; position: number })[], exam = "mains") {
  await client.query(
    `insert into prepnest.writing_tasks(seed_key,chapter_id,mock_no,position,kind,prompt,passage,word_limit,minutes,marks,model_answer,points,exam_label,exam)
     select x.id,x.chapter_id,x.mock_no,x.position,x.kind,x.prompt,x.passage,x.word_limit,x.minutes,x.marks,x.model_answer,x.points,x.exam_label,$2
     from jsonb_to_recordset($1::jsonb) as x(id text,chapter_id uuid,mock_no int,position int,kind text,prompt text,passage text,word_limit int,minutes int,marks int,model_answer text,points jsonb,exam_label text)
     on conflict(seed_key) do update set chapter_id=excluded.chapter_id,mock_no=excluded.mock_no,position=excluded.position,kind=excluded.kind,prompt=excluded.prompt,
       passage=excluded.passage,word_limit=excluded.word_limit,minutes=excluded.minutes,marks=excluded.marks,model_answer=excluded.model_answer,points=excluded.points,
       exam_label=excluded.exam_label,exam=excluded.exam`,
    [JSON.stringify(tasks), exam],
  );
}

/** Reads one mock section, joining split parts (name.json, or name.part1.json + name.part2.json …) question by question. */
export function readMockSection(dir: string, key: string): MockFile | null {
  if (existsSync(path.join(dir, `${key}.json`))) return JSON.parse(readFileSync(path.join(dir, `${key}.json`), "utf8"));
  if (!existsSync(dir)) return null;
  const parts = readdirSync(dir).filter((n) => n.startsWith(`${key}.part`) && n.endsWith(".json")).sort();
  if (!parts.length) return null;
  const files = parts.map((n) => JSON.parse(readFileSync(path.join(dir, n), "utf8")) as MockFile);
  const numbers = [...new Set(files.flatMap((f) => f.mocks.map((m) => m.mock)))].sort((a, b) => a - b);
  return {
    section: key,
    mocks: numbers.map((n) => ({ mock: n, questions: files.flatMap((f) => f.mocks.find((m) => m.mock === n)?.questions ?? []) })),
  };
}

const MOCK_SETS = [
  { exam: "prelims", dir: "mocks", sections: ["english", "quant", "reasoning"], prefix: "jkb-po-prelims", title: "Mock Test" },
  { exam: "mains", dir: "mains-mocks", sections: ["reasoning-mains", "awareness", "english-mains", "data-analysis"], prefix: "jkb-po-mains", title: "Mains Mock" },
  { exam: "ladakh", dir: "ladakh-mocks", sections: ["reasoning", "awareness", "quant", "english"], prefix: "lsssb-paper1", title: "Paper-I Mock" },
  { exam: "rbi", dir: "rga-mocks", sections: ["reasoning", "quant", "english", "awareness"], prefix: "rbi-grade-a-phase1", title: "Phase I Mock" },
];

/**
 * Loads the default mock tests (prelims: src/content/mocks, mains: src/content/mains-mocks).
 * Each mock is stored as ONE row (the whole paper as JSON). Mains descriptive tasks go to writing_tasks.
 * Runs only when the files change.
 */
export async function seedMocks(db: Pool) {
  const hash = createHash("sha256");
  const loaded: { set: (typeof MOCK_SETS)[number]; files: MockFile[]; descriptive: MockFile | null }[] = [];
  for (const set of MOCK_SETS) {
    const dir = path.join(process.cwd(), "src", "content", set.dir);
    try {
      const files = set.sections.map((k) => readMockSection(dir, k));
      if (files.some((f) => !f)) continue; // only complete sets of sections
      const descriptive = readMockSection(dir, "descriptive");
      hash.update(set.exam).update(JSON.stringify(files)).update(JSON.stringify(descriptive));
      loaded.push({ set, files: files as MockFile[], descriptive });
    } catch (e) {
      console.error(`[prepnest] Skipping ${set.exam} mocks: invalid file`, e);
    }
  }
  if (!loaded.length) return;
  const digest = hash.digest("hex");
  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtext('prepnest-mock-seed'))");
    const { rows } = await client.query("select value from prepnest.app_meta where key='mocks_hash'");
    if (rows[0]?.value === digest) {
      await client.query("commit");
      return;
    }
    let count = 0;
    for (const { set, files, descriptive } of loaded) {
      const numbers = [...new Set(files.flatMap((f) => f.mocks.map((m) => m.mock)))].sort((a, b) => a - b);
      for (const n of numbers) {
        const sections = set.sections.map((key, i) => ({ key, questions: files[i].mocks.find((m) => m.mock === n)?.questions ?? [] }));
        if (sections.some((x) => !x.questions.length)) continue; // only complete papers
        await client.query(
          `insert into prepnest.mock_tests(seed_key,title,paper,position,exam) values($1,$2,$3::jsonb,$4,$5)
           on conflict(seed_key) do update set title=excluded.title,paper=excluded.paper,position=excluded.position,exam=excluded.exam`,
          [`${set.prefix}-${n}`, `${set.title} ${n}`, JSON.stringify({ sections }), n, set.exam],
        );
        count++;
      }
      for (const m of descriptive?.mocks ?? []) {
        if (m.tasks?.length) await upsertTasks(client, m.tasks.map((k, i) => ({ ...k, chapter_id: null, mock_no: m.mock, position: i + 1 })), set.exam);
      }
    }
    await client.query(
      "insert into prepnest.app_meta(key,value) values('mocks_hash',$1) on conflict(key) do update set value=excluded.value,updated_at=now()",
      [digest],
    );
    await client.query("commit");
    console.log(`[prepnest] ${count} mock test(s) loaded.`);
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

type PyqQuestion = ContentQuestion & { exam: string; year: number; stage: string; memory_based?: boolean; source_note?: string };
type PyqFile = { pyqs?: Record<string, PyqQuestion[]>; tasks?: Record<string, (WritingTask & { exam: string; year: number; stage: string; source_note?: string })[]> };

/** "IBPS PO 2023 · Prelims · memory-based": how a previous-year item is labelled everywhere. */
export const pyqLabel = (exam: string, year: number, stage: string) => `${exam} ${year} · ${stage} · memory-based`;

/**
 * Previous-year questions (src/content/pyq/*.json), attached to topics by slug. Stored with source_type 'pyq' so
 * normal practice and mocks leave them for the topic's "Previous years" section. Re-loaded only when the files change.
 */
export async function seedPyq(db: Pool) {
  const dir = path.join(process.cwd(), "src", "content", "pyq");
  if (!existsSync(dir)) return;
  const names = readdirSync(dir).filter((n) => n.endsWith(".json")).sort();
  if (!names.length) return;
  const hash = createHash("sha256");
  const files = names.map((n) => {
    const raw = readFileSync(path.join(dir, n), "utf8");
    hash.update(n).update(raw);
    return JSON.parse(raw) as PyqFile;
  });
  const digest = hash.digest("hex");
  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtext('prepnest-pyq-seed'))");
    const { rows: meta } = await client.query("select value from prepnest.app_meta where key='pyq_hash'");
    if (meta[0]?.value === digest) {
      await client.query("commit");
      return;
    }
    const { rows: chapters } = await client.query("select id,slug from prepnest.chapters");
    const chapterOf = new Map(chapters.map((c) => [c.slug as string, c.id as string]));
    const questions: Record<string, unknown>[] = [];
    const tasks: (WritingTask & { chapter_id: string | null; mock_no: number | null; position: number })[] = [];
    for (const f of files) {
      for (const [slug, list] of Object.entries(f.pyqs ?? {})) {
        const chapterId = chapterOf.get(slug);
        if (!chapterId) continue;
        list.forEach((q) =>
          questions.push({
            chapter_id: chapterId, prompt: q.prompt, passage: q.passage ?? null, options: q.options.map((text, i) => ({ id: LETTERS[i], text })), correct_answer: q.answer, explanation: q.explanation,
            solution_steps: q.steps, shortcut: q.shortcut ?? null, difficulty: q.difficulty, seed_key: `pyq/${q.id}`, diagram: q.diagram ?? null,
            figure: q.figure ?? null, exam: q.exam, exam_year: q.year, exam_stage: q.stage, source_note: q.source_note ?? null,
          }),
        );
      }
      for (const [slug, list] of Object.entries(f.tasks ?? {})) {
        const chapterId = chapterOf.get(slug);
        if (!chapterId) continue;
        list.forEach((t, i) => tasks.push({ ...t, chapter_id: chapterId, mock_no: null, position: 100 + i, exam_label: pyqLabel(t.exam, t.year, t.stage) }));
      }
    }
    if (questions.length)
      await client.query(
        `insert into prepnest.questions(chapter_id,prompt,passage,options,correct_answer,explanation,solution_steps,shortcut,difficulty,source_type,seed_key,diagram,figure,exam,exam_year,exam_stage,source_note)
         select x.chapter_id,x.prompt,x.passage,x.options,x.correct_answer,x.explanation,x.solution_steps,x.shortcut,x.difficulty,'pyq',x.seed_key,x.diagram,x.figure,x.exam,x.exam_year,x.exam_stage,x.source_note
         from jsonb_to_recordset($1::jsonb) as x(chapter_id uuid,prompt text,passage text,options jsonb,correct_answer text,explanation text,solution_steps jsonb,shortcut text,difficulty text,seed_key text,diagram jsonb,figure jsonb,exam text,exam_year int,exam_stage text,source_note text)
         on conflict(seed_key) do update set chapter_id=excluded.chapter_id,prompt=excluded.prompt,passage=excluded.passage,options=excluded.options,correct_answer=excluded.correct_answer,
           explanation=excluded.explanation,solution_steps=excluded.solution_steps,shortcut=excluded.shortcut,difficulty=excluded.difficulty,source_type='pyq',diagram=excluded.diagram,
           figure=excluded.figure,exam=excluded.exam,exam_year=excluded.exam_year,exam_stage=excluded.exam_stage,source_note=excluded.source_note,published=true`,
        [JSON.stringify(questions)],
      );
    // Items removed from the files are unpublished (past attempts keep their own copy of each question).
    await client.query("update prepnest.questions set published=false where source_type='pyq' and not (seed_key=any($1::text[]))", [questions.map((q) => q.seed_key)]);
    if (tasks.length) await upsertTasks(client, tasks);
    await client.query(
      "insert into prepnest.app_meta(key,value) values('pyq_hash',$1) on conflict(key) do update set value=excluded.value,updated_at=now()",
      [digest],
    );
    await client.query("commit");
    console.log(`[prepnest] Previous-year questions loaded: ${questions.length} questions, ${tasks.length} writing tasks.`);
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

type ExtraFile = { questions?: Record<string, ContentQuestion[]> };

/**
 * Extra practice questions (src/content/extra/*.json), attached to topics by slug. Stored with source_type 'extra':
 * they join the topic's practice sets and the bank-built mocks, so learners meet fresh questions for longer.
 * Re-loaded only when the files change.
 */
export async function seedExtra(db: Pool) {
  const dir = path.join(process.cwd(), "src", "content", "extra");
  if (!existsSync(dir)) return;
  const names = readdirSync(dir).filter((n) => n.endsWith(".json")).sort();
  const hash = createHash("sha256");
  const files = names.map((n) => {
    const raw = readFileSync(path.join(dir, n), "utf8");
    hash.update(n).update(raw);
    return JSON.parse(raw) as ExtraFile;
  });
  const digest = hash.digest("hex");
  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtext('prepnest-extra-seed'))");
    const { rows: meta } = await client.query("select value from prepnest.app_meta where key='extra_hash'");
    if (meta[0]?.value === digest) {
      await client.query("commit");
      return;
    }
    const { rows: chapters } = await client.query("select id,slug from prepnest.chapters");
    const chapterOf = new Map(chapters.map((c) => [c.slug as string, c.id as string]));
    const questions: Record<string, unknown>[] = [];
    for (const f of files)
      for (const [slug, list] of Object.entries(f.questions ?? {})) {
        const chapterId = chapterOf.get(slug);
        if (!chapterId) continue;
        for (const q of list)
          questions.push({
            chapter_id: chapterId, prompt: q.prompt, passage: q.passage ?? null, options: q.options.map((text, i) => ({ id: LETTERS[i], text })), correct_answer: q.answer,
            explanation: q.explanation, solution_steps: q.steps, shortcut: q.shortcut ?? null, difficulty: q.difficulty, seed_key: `extra/${q.id}`, diagram: q.diagram ?? null, figure: q.figure ?? null,
          });
      }
    if (questions.length)
      await client.query(
        `insert into prepnest.questions(chapter_id,prompt,passage,options,correct_answer,explanation,solution_steps,shortcut,difficulty,source_type,seed_key,diagram,figure)
         select x.chapter_id,x.prompt,x.passage,x.options,x.correct_answer,x.explanation,x.solution_steps,x.shortcut,x.difficulty,'extra',x.seed_key,x.diagram,x.figure
         from jsonb_to_recordset($1::jsonb) as x(chapter_id uuid,prompt text,passage text,options jsonb,correct_answer text,explanation text,solution_steps jsonb,shortcut text,difficulty text,seed_key text,diagram jsonb,figure jsonb)
         on conflict(seed_key) do update set chapter_id=excluded.chapter_id,prompt=excluded.prompt,passage=excluded.passage,options=excluded.options,correct_answer=excluded.correct_answer,
           explanation=excluded.explanation,solution_steps=excluded.solution_steps,shortcut=excluded.shortcut,difficulty=excluded.difficulty,source_type='extra',diagram=excluded.diagram,
           figure=excluded.figure,published=true`,
        [JSON.stringify(questions)],
      );
    // Questions removed from the files are unpublished (past attempts keep their own copy).
    await client.query("update prepnest.questions set published=false where source_type='extra' and not (seed_key=any($1::text[]))", [questions.map((q) => q.seed_key)]);
    await client.query(
      "insert into prepnest.app_meta(key,value) values('extra_hash',$1) on conflict(key) do update set value=excluded.value,updated_at=now()",
      [digest],
    );
    await client.query("commit");
    console.log(`[prepnest] Extra practice questions loaded: ${questions.length}.`);
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
