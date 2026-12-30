// Validates PrepNest content files. Usage: node scripts/validate-content.mjs src/content/*.json
import { readFileSync } from "node:fs";
// Diagram specs are checked against the same schema the app uses.
const { DiagramSchema, diagramTypesFor, figureTypesFor } = await import("../src/lib/diagram.ts");
// A figure is part of the question (e.g. a DI chart), allowed only in data-interpretation topics.
const checkFigure = (where, d) => {
  if (d === undefined) return;
  const allowed = figureTypesFor(topicSlug);
  if (!allowed.includes(d?.type)) return fail(where, allowed.length ? `figure must be ${allowed.join("/")} in this topic` : "this topic should not have figures");
  const r = DiagramSchema.safeParse(d);
  if (!r.success) fail(where, `invalid figure: ${r.error.issues.map((i) => i.path.join(".") + " " + i.message).join("; ")}`);
};
let topicSlug = "";
const checkDiagram = (where, d) => {
  if (d === undefined) return;
  const allowed = diagramTypesFor(topicSlug);
  if (!allowed.includes(d?.type)) return fail(where, allowed.length ? `only ${allowed.join("/")} diagrams make sense in this topic` : "this topic should not have diagrams (see DIAGRAM_TOPICS in src/lib/diagram.ts)");
  const r = DiagramSchema.safeParse(d);
  if (!r.success) fail(where, `invalid diagram: ${r.error.issues.map((i) => i.path.join(".") + " " + i.message).join("; ")}`);
};

// With no arguments (or an unexpanded *.json on Windows), check every file in src/content.
const args = process.argv.slice(2).filter((a) => !a.includes("*"));
const contentDir = new URL("../src/content/", import.meta.url);
const files = args.length
  ? args
  : (await import("node:fs")).readdirSync(contentDir).filter((f) => f.endsWith(".json")).map((f) => "src/content/" + f);
if (!files.length) {
  console.error("Usage: node scripts/validate-content.mjs <file.json> [...]");
  process.exit(2);
}

const LETTERS = ["A", "B", "C", "D", "E"];
// Question ids are database keys, so they must be unique across ALL content files.
const seenIds = new Set();
let errors = 0;
const fail = (where, msg) => {
  errors++;
  console.error(`  ✗ ${where}: ${msg}`);
};
const str = (v) => typeof v === "string" && v.trim().length > 0;
const arr = (v, min, max = Infinity) => Array.isArray(v) && v.length >= min && v.length <= max;

for (const file of files) {
  console.log(`Checking ${file}`);
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    fail(file, `invalid JSON: ${e.message}`);
    continue;
  }
  const s = data.subject;
  if (!s || !str(s.slug) || !str(s.name) || !str(s.description)) fail(file, "subject needs slug, name, description");
  if (s && s.track !== undefined && !["prelims", "mains", "ladakh", "rbi"].includes(s.track)) fail(file, 'subject.track must be "prelims", "mains", "ladakh" or "rbi"');
  // Ladakh SSB questions have 4 options (A-D), like SSC-style tests; bank-exam questions have 5.
  const nOpt = s?.track === "ladakh" ? 4 : 5;
  const okLetters = LETTERS.slice(0, nOpt);
  if (s?.track === "ladakh") for (const t of data.topics ?? []) if (t.slug && !String(t.slug).startsWith("lsb-")) fail(file, `Ladakh topic slugs start with "lsb-" (${t.slug})`);
  if (s?.track === "rbi") for (const t of data.topics ?? []) if (t.slug && !String(t.slug).startsWith("rga-")) fail(file, `RBI Grade A topic slugs start with "rga-" (${t.slug})`);
  // Descriptive writing subjects have writing tasks instead of multiple-choice questions.
  const descriptive = s?.kind === "descriptive";
  if (!arr(data.topics, 1)) {
    fail(file, "topics must be a non-empty array");
    continue;
  }
  for (const t of data.topics) {
    const w = `${file} › ${t.slug ?? "?"}`;
    topicSlug = t.slug;
    if (!str(t.slug) || !/^[a-z0-9-]+$/.test(t.slug)) fail(w, "slug must be kebab-case");
    for (const k of ["title", "tagline"]) if (!str(t[k])) fail(w, `missing ${k}`);
    if (!Number.isInteger(t.position)) fail(w, "position must be an integer");
    if (!Number.isInteger(t.estimated_minutes)) fail(w, "estimated_minutes must be an integer");
    if (!["high", "medium", "low"].includes(t.importance)) fail(w, "importance must be high|medium|low");
    const L = t.lesson ?? {};
    if (!arr(L.what_is_it, 2, 5) || !L.what_is_it.every(str)) fail(w, "lesson.what_is_it: 2-5 paragraphs");
    if (!str(L.real_life)) fail(w, "lesson.real_life missing");
    if (!arr(L.key_concepts, 3, 7) || !L.key_concepts.every((c) => str(c.title) && str(c.body))) fail(w, "lesson.key_concepts: 3-7 items with title, body");
    if (!arr(L.shortcuts, 3, 7) || !L.shortcuts.every((c) => str(c.title) && str(c.trick) && str(c.example))) fail(w, "lesson.shortcuts: 3-7 items with title, trick, example");
    if (!arr(L.question_patterns, 2, 6) || !L.question_patterns.every((c) => str(c.name) && str(c.how_to_spot) && str(c.approach))) fail(w, "lesson.question_patterns: 2-6 items with name, how_to_spot, approach");
    if (!arr(L.common_mistakes, 3, 6) || !L.common_mistakes.every(str)) fail(w, "lesson.common_mistakes: 3-6 strings");
    if (!arr(L.speed_tips, 2, 5) || !L.speed_tips.every(str)) fail(w, "lesson.speed_tips: 2-5 strings");
    if (!arr(L.remember, 2, 10) || !L.remember.every(str)) fail(w, "lesson.remember: 2-10 strings");
    (L.key_concepts ?? []).forEach((c, i) => checkDiagram(`${w} concept ${i + 1}`, c.diagram));
    if ((L.shortcuts ?? []).some((c) => c.why !== undefined && !str(c.why))) fail(w, "lesson.shortcuts: 'why' must be a non-empty string when present");
    (L.shortcuts ?? []).forEach((c, i) => checkDiagram(`${w} shortcut ${i + 1}`, c.diagram));
    if (!arr(t.examples, 3, 10)) fail(w, "examples: 3-10 items");
    for (const [i, e] of (t.examples ?? []).entries()) {
      if (!str(e.prompt) || !str(e.answer) || !arr(e.steps, 2) || !e.steps.every(str)) fail(`${w} example ${i + 1}`, "needs prompt, answer, steps (>=2)");
      if (!["easy", "medium", "hard"].includes(e.difficulty)) fail(`${w} example ${i + 1}`, "difficulty must be easy|medium|hard");
      checkDiagram(`${w} example ${i + 1}`, e.diagram);
      // Learners pick an answer before the solution opens. Writing (descriptive) examples may skip options.
      const ew = `${w} example ${i + 1}`;
      if (e.options === undefined) {
        if (!descriptive) fail(ew, `needs options (${nOpt}) and correct`);
      } else {
        if (!arr(e.options, nOpt, nOpt) || !e.options.every(str)) fail(ew, `options: exactly ${nOpt} non-empty strings`);
        else if (new Set(e.options.map((o) => o.trim().toLowerCase())).size !== nOpt) fail(ew, "options must be distinct");
        if (!LETTERS.slice(0, nOpt).includes(e.correct)) fail(ew, `correct must be one of ${LETTERS.slice(0, nOpt).join("")}`);
        if (/\(a\)[\s\S]*\(b\)/.test(e.prompt ?? "")) fail(ew, "prompt still lists (a)/(b) options inline; move them into options");
        if ((e.options ?? []).some((o) => /^\(?[a-e][).]\s/i.test(o))) fail(ew, "options must not start with a letter label");
      }
    }
    if (descriptive) {
      if (!arr(t.tasks, 6, 12)) fail(w, `tasks: 6-12 writing tasks (found ${t.tasks?.length ?? 0})`);
      for (const [i, k] of (t.tasks ?? []).entries()) {
        const kw = `${w} task ${i + 1}`;
        if (!str(k.id)) fail(kw, "missing id");
        else if (seenIds.has(k.id)) fail(kw, `duplicate id ${k.id}`);
        else seenIds.add(k.id);
        if (!["essay", "comprehension", "letter", "precis"].includes(k.kind)) fail(kw, "kind must be essay|comprehension|letter|precis");
        if (!str(k.prompt)) fail(kw, "missing prompt");
        if ((k.kind === "comprehension" || k.kind === "precis") && !str(k.passage)) fail(kw, `${k.kind} needs a passage`);
        if (!Number.isInteger(k.word_limit) || k.word_limit < 50 || k.word_limit > 400) fail(kw, "word_limit: 50-400");
        if (!Number.isInteger(k.minutes) || k.minutes < 5 || k.minutes > 30) fail(kw, "minutes: 5-30");
        if (!Number.isInteger(k.marks) || k.marks < 5 || k.marks > 25) fail(kw, "marks: 5-25");
        if (!str(k.model_answer)) fail(kw, "missing model_answer");
        if (!arr(k.points, 3, 8) || !k.points.every(str)) fail(kw, "points: 3-8 key points");
      }
      continue;
    }
    if (!arr(t.questions, 15, 15)) fail(w, `questions: exactly 15 (found ${t.questions?.length ?? 0})`);
    const diff = { easy: 0, medium: 0, hard: 0 };
    for (const [i, q] of (t.questions ?? []).entries()) {
      const qw = `${w} Q${i + 1}`;
      if (!str(q.id)) fail(qw, "missing id");
      else if (seenIds.has(q.id)) fail(qw, `duplicate id ${q.id}`);
      else seenIds.add(q.id);
      if (!str(q.prompt)) fail(qw, "missing prompt");
      if (q.passage !== undefined && !str(q.passage)) fail(qw, "passage must be a non-empty string when present");
      if (!arr(q.options, nOpt, nOpt) || !q.options.every(str)) fail(qw, `exactly ${nOpt} non-empty options`);
      else if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== nOpt) fail(qw, "options must be distinct");
      if (!okLetters.includes(q.answer)) fail(qw, `answer must be ${okLetters[0]}-${okLetters.at(-1)}`);
      if (!str(q.explanation)) fail(qw, "missing explanation");
      checkDiagram(qw, q.diagram);
      checkFigure(qw, q.figure);
      if (!arr(q.steps, 1) || !q.steps.every(str)) fail(qw, "steps: at least 1 string");
      if (!["easy", "medium", "hard"].includes(q.difficulty)) fail(qw, "difficulty must be easy|medium|hard");
      else diff[q.difficulty]++;
    }
    if (t.questions?.length === 15 && (diff.easy < 4 || diff.medium < 4 || diff.hard < 4)) fail(w, `difficulty mix should be 5 easy / 5 medium / 5 hard (got ${JSON.stringify(diff)})`);
  }
  console.log(`  ${data.topics.length} topics`);
}
if (errors) {
  console.error(`\n${errors} problem(s) found.`);
  process.exit(1);
}
console.log("\nAll content valid.");
