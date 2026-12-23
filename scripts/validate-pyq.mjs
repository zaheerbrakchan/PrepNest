// Validates previous-year question files. Usage: node scripts/validate-pyq.mjs [src/content/pyq/x.json ...]
// With no arguments, checks every file in src/content/pyq.
import { readFileSync, readdirSync, existsSync } from "node:fs";
const { DiagramSchema, diagramTypesFor, FIGURE_TOPICS } = await import("../src/lib/diagram.ts");

const root = new URL("../src/content/", import.meta.url);
const pyqDir = new URL("pyq/", root);
const args = process.argv.slice(2).filter((a) => !a.includes("*"));
const files = args.length ? args : existsSync(pyqDir) ? readdirSync(pyqDir).filter((f) => f.endsWith(".json")).map((f) => "src/content/pyq/" + f) : [];

// Known topics: slug → kind ("mcq" or "descriptive"), plus every bank prompt (to catch copies of our own questions).
const topics = new Map();
const bankPrompts = new Set();
for (const f of readdirSync(root).filter((x) => x.endsWith(".json"))) {
  const j = JSON.parse(readFileSync(new URL(f, root), "utf8"));
  for (const t of j.topics ?? []) {
    topics.set(t.slug, j.subject?.kind === "descriptive" ? "descriptive" : "mcq");
    for (const q of t.questions ?? []) bankPrompts.add(norm(q.prompt));
  }
}
function norm(s) {
  return String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
}

const EXAMS = ["IBPS PO", "J&K Bank PO", "IBPS Clerk", "IBPS RRB PO", "SBI PO", "SBI Clerk"];
const LETTERS = ["A", "B", "C", "D", "E"];
let errors = 0;
const fail = (where, msg) => {
  errors++;
  console.error(`  ✗ ${where}: ${msg}`);
};
const str = (v) => typeof v === "string" && v.trim().length > 0;
const ids = new Set();

function checkLabel(w, q) {
  if (!str(q.id)) fail(w, "id missing");
  else if (ids.has(q.id)) fail(w, `duplicate id ${q.id}`);
  else ids.add(q.id);
  if (!EXAMS.includes(q.exam)) fail(w, `exam must be one of ${EXAMS.join(", ")}`);
  if (!Number.isInteger(q.year) || q.year < 2021 || q.year > 2026) fail(w, "year must be 2021–2026");
  if (!["Prelims", "Mains"].includes(q.stage)) fail(w, 'stage must be "Prelims" or "Mains"');
  if (q.memory_based !== true) fail(w, "memory_based must be true (IBPS does not publish papers)");
  if (!str(q.source_note)) fail(w, "source_note missing");
}

if (!files.length) console.log("No previous-year files yet (src/content/pyq/*.json).");
for (const file of files) {
  console.log(`Checking ${file}`);
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    fail(file, `not valid JSON: ${e.message}`);
    continue;
  }
  let count = 0;
  for (const [slug, list] of Object.entries(data.pyqs ?? {})) {
    if (topics.get(slug) !== "mcq") fail(slug, "unknown topic slug (or a writing topic: use \"tasks\")");
    if (!Array.isArray(list) || !list.length) {
      fail(slug, "needs a non-empty list");
      continue;
    }
    list.forEach((q, i) => {
      const w = `${slug}[${i}] ${q.id ?? ""}`;
      count++;
      checkLabel(w, q);
      if (!str(q.prompt)) fail(w, "prompt missing");
      if (!Array.isArray(q.options) || q.options.length < 4 || q.options.length > 5 || !q.options.every(str)) fail(w, "4–5 non-empty options");
      else if (new Set(q.options.map(norm)).size !== q.options.length) fail(w, "duplicate options");
      if (!LETTERS.slice(0, q.options?.length ?? 5).includes(q.answer)) fail(w, "answer must be an option letter");
      if (!str(q.explanation)) fail(w, "explanation missing");
      if (!Array.isArray(q.steps) || !q.steps.length || !q.steps.every(str)) fail(w, "steps: at least one");
      if (!["easy", "medium", "hard"].includes(q.difficulty)) fail(w, "difficulty easy|medium|hard");
      if (bankPrompts.has(norm(q.prompt)) && !q.passage) fail(w, "same prompt as a practice-bank question");
      if (q.diagram !== undefined) {
        const allowed = diagramTypesFor(slug);
        if (!allowed.includes(q.diagram?.type)) fail(w, allowed.length ? `diagram must be ${allowed.join("/")}` : "no diagrams in this topic");
        else if (!DiagramSchema.safeParse(q.diagram).success) fail(w, "invalid diagram");
      }
      if (q.figure !== undefined) {
        const allowed = FIGURE_TOPICS[slug] ?? [];
        if (!allowed.includes(q.figure?.type)) fail(w, allowed.length ? `figure must be ${allowed.join("/")}` : "no figures in this topic");
        else {
          const r = DiagramSchema.safeParse(q.figure);
          if (!r.success) fail(w, `invalid figure: ${r.error.issues.map((x) => x.path.join(".") + " " + x.message).join("; ")}`);
        }
      }
    });
    // A set (shared passage) must be consecutive.
    const seen = new Set();
    let prev = null;
    for (const q of list) {
      const p = q.passage ? norm(q.passage) : null;
      if (p && p !== prev && seen.has(p)) fail(slug, `set "${q.passage.slice(0, 40)}…" is split; keep its questions together`);
      if (p) seen.add(p);
      prev = p;
    }
  }
  for (const [slug, list] of Object.entries(data.tasks ?? {})) {
    if (topics.get(slug) !== "descriptive") fail(slug, "tasks are only for descriptive (writing) topics");
    for (const [i, t] of (list ?? []).entries()) {
      const w = `${slug} task[${i}] ${t.id ?? ""}`;
      count++;
      checkLabel(w, t);
      if (!["essay", "letter", "comprehension"].includes(t.kind)) fail(w, "kind essay|letter|comprehension");
      if (!str(t.prompt)) fail(w, "prompt missing");
      if (t.kind === "comprehension" && !str(t.passage)) fail(w, "comprehension needs a passage");
      if (!Number.isInteger(t.word_limit) || t.word_limit < 50 || t.word_limit > 400) fail(w, "word_limit 50–400");
      if (!Number.isInteger(t.minutes) || t.minutes < 5 || t.minutes > 40) fail(w, "minutes 5–40");
      if (!Number.isInteger(t.marks) || t.marks < 5 || t.marks > 30) fail(w, "marks 5–30");
      if (!str(t.model_answer)) fail(w, "model_answer missing");
      if (!Array.isArray(t.points) || t.points.length < 3 || t.points.length > 8) fail(w, "3–8 points");
    }
  }
  console.log(`  ${count} item(s)`);
}
if (errors) {
  console.error(`\n${errors} problem(s) found.`);
  process.exit(1);
}
console.log("\nAll previous-year questions valid.");
