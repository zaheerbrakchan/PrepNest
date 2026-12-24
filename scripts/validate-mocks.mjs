// Validates the default mock papers. Usage: node scripts/validate-mocks.mjs [prelims|mains|ladakh|rbi]
// Checks every paper against the official structure and the blueprint in src/lib/mock-plan.ts.
import { existsSync, readFileSync, readdirSync } from "node:fs";
const { EXAMS, ENGLISH_MISC, ARITHMETIC } = await import("../src/lib/mock-plan.ts");
const { DiagramSchema, diagramTypesFor, figureTypesFor } = await import("../src/lib/diagram.ts");
const exam = EXAMS[["mains", "ladakh", "rbi"].includes(process.argv[2]) ? process.argv[2] : "prelims"];
const N = exam.options;
const LET = ["A", "B", "C", "D", "E"].slice(0, N);
const MOCK_SECTIONS = exam.sections;
const BLUEPRINT = exam.blueprint;

let errors = 0;
const fail = (where, msg) => {
  errors++;
  console.error(`✗ ${where}: ${msg}`);
};
const norm = (s) => String(s).toLowerCase().replace(/\s+/g, " ").trim();

// Topic slugs and practice prompts from the topic banks.
const topics = new Set();
const bankPrompts = new Set();
for (const name of readdirSync("src/content").filter((n) => n.endsWith(".json"))) {
  const file = JSON.parse(readFileSync(`src/content/${name}`, "utf8"));
  for (const t of file.topics ?? []) {
    topics.add(t.slug);
    for (const q of t.questions ?? []) bankPrompts.add(norm(q.prompt));
  }
}

const ids = new Set();
const seenPrompts = new Map();
for (const def of MOCK_SECTIONS) {
  // A section may be one file or split into parts (name.part1.json, name.part2.json …), joined mock by mock.
  const dir = `src/content/${exam.dir}`;
  const path = `${dir}/${def.key}.json`;
  const parts = existsSync(dir) ? readdirSync(dir).filter((n) => n.startsWith(`${def.key}.part`) && n.endsWith(".json")).sort() : [];
  if (!existsSync(path) && !parts.length) {
    fail(path, "missing");
    continue;
  }
  let file;
  if (existsSync(path)) file = JSON.parse(readFileSync(path, "utf8"));
  else {
    const pf = parts.map((n) => JSON.parse(readFileSync(`${dir}/${n}`, "utf8")));
    const nums = [...new Set(pf.flatMap((f) => f.mocks.map((m) => m.mock)))].sort((x, y) => x - y);
    file = { section: def.key, mocks: nums.map((n) => ({ mock: n, questions: pf.flatMap((f) => f.mocks.find((m) => m.mock === n)?.questions ?? []) })) };
  }
  if (file.section !== def.key) fail(path, `section should be "${def.key}"`);
  console.log(`Checking ${path}: ${file.mocks?.length ?? 0} mock(s)`);
  for (const mock of file.mocks ?? []) {
    const w = `${def.key} mock ${mock.mock}`;
    const qs = mock.questions ?? [];
    if (qs.length !== def.questions) fail(w, `has ${qs.length} questions, needs ${def.questions}`);

    // Blueprint counts per topic.
    const count = {};
    for (const q of qs) count[q.topic] = (count[q.topic] ?? 0) + 1;
    const expected = {};
    for (const slot of BLUEPRINT[def.key]) if (!slot.topic.startsWith("@")) expected[slot.topic] = (expected[slot.topic] ?? 0) + slot.count;
    for (const [t, n] of Object.entries(expected)) if ((count[t] ?? 0) !== n) fail(w, `${t}: ${count[t] ?? 0} questions, blueprint says ${n}`);
    for (const slot of BLUEPRINT[def.key].filter((s) => s.topic.startsWith("@"))) {
      const group = slot.topic === "@english-misc" ? ENGLISH_MISC : ARITHMETIC;
      const n = group.reduce((m, t) => m + (count[t] ?? 0), 0);
      if (n !== slot.count) fail(w, `${slot.topic}: ${n} questions, blueprint says ${slot.count}`);
      if (slot.topic === "@arithmetic") for (const t of ARITHMETIC) if (!count[t]) fail(w, `arithmetic topic ${t} is missing`);
    }
    for (const t of Object.keys(count)) {
      if (!topics.has(t)) fail(w, `unknown topic "${t}"`);
      if (!(t in expected) && !ENGLISH_MISC.includes(t) && !ARITHMETIC.includes(t)) fail(w, `topic "${t}" is not in the ${def.key} blueprint`);
    }

    // Sets must be consecutive and carry a passage.
    const setTopics = new Set(BLUEPRINT[def.key].filter((s) => s.set).map((s) => s.topic));
    const closed = new Set();
    let prev = null;
    qs.forEach((q, i) => {
      const qw = `${w} › ${q.id ?? `#${i + 1}`}`;
      if (setTopics.has(q.topic) && !q.passage) fail(qw, `${q.topic} questions need the shared passage`);
      if (q.passage) {
        if (q.passage !== prev && closed.has(q.passage)) fail(qw, "passage set is split (its questions must be consecutive)");
        if (prev && q.passage !== prev) closed.add(prev);
      } else if (prev) closed.add(prev);
      prev = q.passage || null;

      if (!q.id || ids.has(q.id)) fail(qw, "id missing or duplicated");
      ids.add(q.id);
      if (!String(q.prompt ?? "").trim()) fail(qw, "prompt missing");
      if (!Array.isArray(q.options) || q.options.length !== N) fail(qw, `needs exactly ${N} options`);
      else if (new Set(q.options.map((o) => norm(typeof o === "string" ? o : o.text))).size !== N) fail(qw, "options must be distinct");
      if (!LET.includes(q.answer)) fail(qw, `answer must be ${LET[0]}–${LET.at(-1)}`);
      if (!String(q.explanation ?? "").trim()) fail(qw, "explanation missing");
      if (!Array.isArray(q.steps) || !q.steps.length) fail(qw, "steps missing");
      if (!["easy", "medium", "hard"].includes(q.difficulty)) fail(qw, "difficulty must be easy/medium/hard");
      if (q.figure !== undefined) {
        const allowedF = figureTypesFor(q.topic);
        if (!allowedF.includes(q.figure?.type)) fail(qw, `figure not allowed in ${q.topic}`);
        else if (!DiagramSchema.safeParse(q.figure).success) fail(qw, "invalid figure");
      }
      if (q.diagram !== undefined) {
        const allowed = diagramTypesFor(q.topic);
        if (!allowed.includes(q.diagram?.type)) fail(qw, allowed.length ? `only ${allowed.join("/")} diagrams in ${q.topic}` : `${q.topic} should have no diagram`);
        else if (!DiagramSchema.safeParse(q.diagram).success) fail(qw, "invalid diagram");
      }
      const key = norm(q.prompt) + "|" + norm(q.passage ?? "");
      if (!q.passage && bankPrompts.has(norm(q.prompt))) fail(qw, "repeats a practice question");
      if (seenPrompts.has(key)) fail(qw, `repeats ${seenPrompts.get(key)}`);
      seenPrompts.set(key, q.id);
    });

    const letters = Object.fromEntries(LET.map((l) => [l, qs.filter((q) => q.answer === l).length]));
    const diff = Object.fromEntries(["easy", "medium", "hard"].map((d) => [d, qs.filter((q) => q.difficulty === d).length]));
    console.log(`  mock ${mock.mock}: answers ${JSON.stringify(letters)} · difficulty ${JSON.stringify(diff)}`);
  }
}

if (errors) {
  console.error(`\n${errors} problem(s) found.`);
  process.exit(1);
}
console.log("\nAll mock papers valid.");
