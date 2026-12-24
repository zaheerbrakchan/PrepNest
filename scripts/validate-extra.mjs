// Validates extra practice questions (src/content/extra/*.json). Usage: node scripts/validate-extra.mjs [file ...]
// Shape: { "questions": { "<topic-slug>": [ { id, prompt, passage?, options[5], answer, explanation, steps[], difficulty, diagram? } ] } }
// Extra questions join a topic's practice bank and the bank-built mocks; they never change the topic's own 15.
import { readFileSync, readdirSync, existsSync } from "node:fs";
const { DiagramSchema, diagramTypesFor } = await import("../src/lib/diagram.ts");

const root = new URL("../src/content/", import.meta.url);
const dir = new URL("extra/", root);
const args = process.argv.slice(2).filter((a) => !a.includes("*"));
const files = args.length ? args : existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => "src/content/extra/" + f) : [];

const norm = (s) => String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
// Known MCQ topics, their option count, and every prompt already in use (bank questions keyed by passage + prompt).
const topics = new Map();
const used = new Set();
for (const f of readdirSync(root).filter((x) => x.endsWith(".json"))) {
  const j = JSON.parse(readFileSync(new URL(f, root), "utf8"));
  if (j.subject?.kind === "descriptive") continue;
  for (const t of j.topics ?? []) {
    topics.set(t.slug, j.subject?.track === "ladakh" ? 4 : 5);
    for (const q of t.questions ?? []) used.add(norm(q.passage) + "|" + norm(q.prompt));
  }
}

const LETTERS = ["A", "B", "C", "D", "E"];
let errors = 0;
const fail = (where, msg) => {
  errors++;
  console.error(`  ✗ ${where}: ${msg}`);
};
const str = (v) => typeof v === "string" && v.trim().length > 0;
const ids = new Set();

if (!files.length) console.log("No extra question files yet (src/content/extra/*.json).");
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
  const letters = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  for (const [slug, list] of Object.entries(data.questions ?? {})) {
    const nOpt = topics.get(slug);
    if (!nOpt) fail(slug, "unknown multiple-choice topic slug");
    if (!Array.isArray(list) || !list.length) {
      fail(slug, "needs a non-empty list");
      continue;
    }
    const sets = new Map();
    list.forEach((q, i) => {
      const w = `${slug}[${i}] ${q.id ?? ""}`;
      count++;
      if (!str(q.id) || !q.id.startsWith("ext-")) fail(w, 'id must start with "ext-"');
      else if (ids.has(q.id)) fail(w, `duplicate id ${q.id}`);
      else ids.add(q.id);
      if (!str(q.prompt)) fail(w, "prompt missing");
      if (q.passage !== undefined && !str(q.passage)) fail(w, "passage must be a non-empty string when present");
      if (q.passage) sets.set(q.passage, (sets.get(q.passage) ?? 0) + 1);
      if (!Array.isArray(q.options) || q.options.length !== (nOpt ?? 5) || !q.options.every(str)) fail(w, `exactly ${nOpt ?? 5} non-empty options`);
      else if (new Set(q.options.map(norm)).size !== q.options.length) fail(w, "duplicate options");
      if ((q.options ?? []).some((o) => /^\(?[a-e][).]\s/i.test(o))) fail(w, "options must not start with a letter label");
      if (!LETTERS.slice(0, nOpt ?? 5).includes(q.answer)) fail(w, "answer must be an option letter");
      else letters[q.answer]++;
      if (!str(q.explanation)) fail(w, "explanation missing");
      if (!Array.isArray(q.steps) || !q.steps.length || !q.steps.every(str)) fail(w, "steps: at least one");
      if (!["easy", "medium", "hard"].includes(q.difficulty)) fail(w, "difficulty easy|medium|hard");
      const key = norm(q.passage) + "|" + norm(q.prompt);
      if (used.has(key)) fail(w, "same question as one already in the bank");
      used.add(key);
      if (q.diagram !== undefined) {
        const allowed = diagramTypesFor(slug);
        if (!allowed.includes(q.diagram?.type)) fail(w, allowed.length ? `diagram must be ${allowed.join("/")}` : "no diagrams in this topic");
        else if (!DiagramSchema.safeParse(q.diagram).success) fail(w, "invalid diagram");
      }
    });
    for (const [p, n] of sets) if (n < 3) fail(slug, `a passage/set needs at least 3 questions (found ${n}): "${p.slice(0, 50)}…"`);
  }
  console.log(`  ${count} questions · answers ${JSON.stringify(letters)}`);
}
if (errors) {
  console.error(`\n${errors} problem(s) found.`);
  process.exit(1);
}
console.log("\nAll extra question files valid.");
