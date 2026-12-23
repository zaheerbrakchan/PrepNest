// The J&K Bank PO prelims paper, as the official notification describes it (J&K Bank, Nov 2026, section E "Examination structure").
// Pure data only: imported by the app and by scripts/validate-mocks.mjs.

export type SectionKey = "english" | "quant" | "reasoning";

/** Order, size, marks and time of each section. Each section is separately timed. */
export const MOCK_SECTIONS: { key: SectionKey; name: string; questions: number; marks: number; minutes: number }[] = [
  { key: "english", name: "English Language", questions: 30, marks: 30, minutes: 20 },
  { key: "quant", name: "Quantitative Aptitude", questions: 35, marks: 30, minutes: 20 },
  { key: "reasoning", name: "Reasoning Ability", questions: 35, marks: 40, minutes: 20 },
];

/** A wrong answer loses one fourth of the marks of that question. Blank answers lose nothing. */
export const NEGATIVE_FRACTION = 0.25;

/** Official minimum aggregate in prelims (sectional cut-offs are set by IBPS each year). */
export const MIN_AGGREGATE = { general: 40, reserved: 35 };

export const ENGLISH_MISC = ["word-swap", "misspelt-words", "sentence-improvement", "vocabulary"];
export const ARITHMETIC = [
  "percentage",
  "profit-loss",
  "interest",
  "ratio-proportion",
  "average",
  "ages",
  "time-work",
  "time-speed-distance",
  "mixture-alligation",
  "number-system",
  "mensuration",
  "permutation-combination",
  "probability",
];

export type Slot = { topic: string; count: number; set?: boolean };

/**
 * What one mock paper contains, section by section, in paper order.
 * "@english-misc" = 3 questions from ENGLISH_MISC; "@arithmetic" = 15 questions covering every ARITHMETIC topic.
 */
export const BLUEPRINT: Record<SectionKey, Slot[]> = {
  english: [
    { topic: "reading-comprehension", count: 8, set: true },
    { topic: "cloze-test", count: 6, set: true },
    { topic: "error-spotting", count: 5 },
    { topic: "fillers", count: 4 },
    { topic: "para-jumbles", count: 4, set: true },
    { topic: "@english-misc", count: 3 },
  ],
  quant: [
    { topic: "simplification-approximation", count: 5 },
    { topic: "number-series", count: 5 },
    { topic: "quadratic-equations", count: 5 },
    { topic: "data-interpretation", count: 5, set: true },
    { topic: "@arithmetic", count: 15 },
  ],
  reasoning: [
    { topic: "puzzles", count: 5, set: true },
    { topic: "puzzles", count: 5, set: true },
    { topic: "seating-arrangement", count: 5, set: true },
    { topic: "syllogism", count: 4 },
    { topic: "inequality", count: 4 },
    { topic: "coding-decoding", count: 4 },
    { topic: "blood-relations", count: 3 },
    { topic: "direction-distance", count: 2 },
    { topic: "order-ranking", count: 1 },
    { topic: "alphanumeric-series", count: 2 },
  ],
};

/**
 * Puzzle and seating sets in AI mocks come from the verified question bank: one wrong AI puzzle spoils five
 * questions at once, so these are never generated live.
 */
export const BANK_ONLY_SETS = ["puzzles", "seating-arrangement"];

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The blueprint with the "@" groups turned into concrete topics (a fresh mix each time). */
export function expandBlueprint(): Record<SectionKey, Slot[]> {
  const out = {} as Record<SectionKey, Slot[]>;
  for (const { key } of MOCK_SECTIONS) {
    out[key] = BLUEPRINT[key].flatMap((slot) => {
      if (slot.topic === "@english-misc") return shuffle(ENGLISH_MISC).slice(0, slot.count).map((topic) => ({ topic, count: 1 }));
      if (slot.topic === "@arithmetic") {
        const extra = shuffle(ARITHMETIC).slice(0, slot.count - ARITHMETIC.length);
        return ARITHMETIC.map((topic) => ({ topic, count: 1 + extra.filter((t) => t === topic).length }));
      }
      return [slot];
    });
  }
  return out;
}

// ───────────────────────── Mains ─────────────────────────
// Official mains (same notification, section E.B): objective tests separately timed, 1/4 negative marking,
// plus a 30-minute descriptive paper (essay & comprehension) on economic/social issues, banking & technology trends, current events, ethics.

export type MainsKey = "reasoning-mains" | "awareness" | "english-mains" | "data-analysis";

export const MAINS_SECTIONS: { key: MainsKey; name: string; questions: number; marks: number; minutes: number }[] = [
  { key: "reasoning-mains", name: "Reasoning", questions: 40, marks: 60, minutes: 45 },
  { key: "awareness", name: "General / Economy / Banking Awareness", questions: 50, marks: 60, minutes: 35 },
  { key: "english-mains", name: "English Language", questions: 40, marks: 20, minutes: 35 },
  { key: "data-analysis", name: "Data Analysis & Interpretation", questions: 40, marks: 60, minutes: 45 },
];

export const DESCRIPTIVE = { questions: 2, marks: 25, minutes: 30 };

export const MAINS_BLUEPRINT: Record<MainsKey, Slot[]> = {
  "reasoning-mains": [
    { topic: "advanced-puzzles", count: 5, set: true },
    { topic: "advanced-puzzles", count: 5, set: true },
    { topic: "advanced-puzzles", count: 5, set: true },
    { topic: "advanced-seating", count: 5, set: true },
    { topic: "input-output", count: 5, set: true },
    { topic: "critical-reasoning", count: 5 },
    { topic: "statement-based", count: 5 },
    { topic: "advanced-logic", count: 5 },
  ],
  awareness: [
    { topic: "banking-basics", count: 5 },
    { topic: "rbi-monetary-policy", count: 5 },
    { topic: "banking-terms", count: 5 },
    { topic: "financial-institutions", count: 5 },
    { topic: "digital-payments", count: 5 },
    { topic: "financial-inclusion-schemes", count: 5 },
    { topic: "indian-economy", count: 5 },
    { topic: "financial-markets", count: 5 },
    { topic: "international-organisations", count: 5 },
    { topic: "banking-laws", count: 5 },
  ],
  "english-mains": [
    { topic: "advanced-rc", count: 5, set: true },
    { topic: "advanced-rc", count: 5, set: true },
    { topic: "sentence-connectors", count: 5 },
    { topic: "phrase-replacement", count: 6 },
    { topic: "odd-sentence-out", count: 5 },
    { topic: "match-the-columns", count: 5 },
    { topic: "word-usage", count: 5 },
    { topic: "para-jumbles", count: 4, set: true },
  ],
  "data-analysis": [
    { topic: "table-di", count: 5, set: true },
    { topic: "bar-line-di", count: 5, set: true },
    { topic: "pie-di", count: 5, set: true },
    { topic: "caselet-di", count: 5, set: true },
    { topic: "missing-di", count: 5, set: true },
    { topic: "quantity-comparison", count: 5 },
    { topic: "data-sufficiency-quant", count: 3 },
    { topic: "arithmetic-word-problems", count: 7 },
  ],
};

/**
 * In AI mains mocks these come from the verified bank: puzzle/seating/input-output sets (one wrong set spoils five
 * questions), chart DI sets (the chart is the data), and awareness (facts must be right, never invented).
 */
export const MAINS_BANK_ONLY = [
  "advanced-puzzles",
  "advanced-seating",
  "input-output",
  "table-di",
  "bar-line-di",
  "pie-di",
  "missing-di",
  "banking-basics",
  "rbi-monetary-policy",
  "banking-terms",
  "financial-institutions",
  "digital-payments",
  "financial-inclusion-schemes",
  "indian-economy",
  "financial-markets",
  "international-organisations",
  "banking-laws",
];

// ───────────────────────── Ladakh SSB (LSSSSB) Graduate Level, Paper-I ─────────────────────────
// Advertisement LSSSSB/2026/01 (as summarised by job portals; the official PDF was not reachable): one common
// Paper-I for every post, an English-medium tablet-based test of 100 questions / 100 marks in 90 minutes,
// 25 questions per section, 0.25 marks off per wrong answer. One timer for the whole paper (sections not timed
// separately), and 4 options per question as in SSC-style tests.

export type LadakhKey = "reasoning" | "awareness" | "quant" | "english";

export const LADAKH_SECTIONS: { key: LadakhKey; name: string; questions: number; marks: number; minutes: number }[] = [
  { key: "reasoning", name: "General Intelligence", questions: 25, marks: 25, minutes: 22 },
  { key: "awareness", name: "General Awareness", questions: 25, marks: 25, minutes: 18 },
  { key: "quant", name: "Quantitative Aptitude", questions: 25, marks: 25, minutes: 28 },
  { key: "english", name: "English Language", questions: 25, marks: 25, minutes: 22 },
];

/** Paper-I is one 90-minute paper; the per-section minutes above are only a suggested pace. */
export const LADAKH_MINUTES = 90;

export const LADAKH_BLUEPRINT: Record<LadakhKey, Slot[]> = {
  reasoning: [
    { topic: "lsb-analogy", count: 2 },
    { topic: "lsb-classification", count: 2 },
    { topic: "lsb-series", count: 2 },
    { topic: "lsb-coding-decoding", count: 3 },
    { topic: "lsb-blood-relations", count: 2 },
    { topic: "lsb-direction-distance", count: 2 },
    { topic: "lsb-order-ranking", count: 1 },
    { topic: "lsb-syllogism", count: 2 },
    { topic: "lsb-venn-diagrams", count: 1 },
    { topic: "lsb-math-operations", count: 2 },
    { topic: "lsb-calendar-clock", count: 2 },
    { topic: "lsb-seating-arrangement", count: 1 },
    { topic: "lsb-non-verbal-reasoning", count: 3 },
  ],
  awareness: [
    { topic: "lsb-ladakh-history", count: 2 },
    { topic: "lsb-ladakh-geography", count: 2 },
    { topic: "lsb-ladakh-culture", count: 2 },
    { topic: "lsb-ladakh-administration", count: 2 },
    { topic: "lsb-indian-history", count: 2 },
    { topic: "lsb-indian-geography", count: 2 },
    { topic: "lsb-indian-polity", count: 3 },
    { topic: "lsb-indian-economy", count: 2 },
    { topic: "lsb-general-science", count: 3 },
    { topic: "lsb-static-gk", count: 2 },
    { topic: "lsb-current-affairs", count: 3 },
  ],
  quant: [
    { topic: "lsb-number-system", count: 2 },
    { topic: "lsb-simplification", count: 2 },
    { topic: "lsb-percentage", count: 2 },
    { topic: "lsb-ratio-average", count: 2 },
    { topic: "lsb-profit-loss", count: 2 },
    { topic: "lsb-interest", count: 2 },
    { topic: "lsb-time-work", count: 2 },
    { topic: "lsb-speed-distance", count: 2 },
    { topic: "lsb-algebra", count: 2 },
    { topic: "lsb-geometry", count: 2 },
    { topic: "lsb-trigonometry", count: 2 },
    { topic: "lsb-mensuration", count: 2 },
    { topic: "lsb-data-interpretation", count: 1 },
  ],
  english: [
    { topic: "lsb-reading-comprehension", count: 5, set: true },
    { topic: "lsb-cloze-test", count: 5, set: true },
    { topic: "lsb-error-spotting", count: 3 },
    { topic: "lsb-fill-blanks", count: 2 },
    { topic: "lsb-synonyms-antonyms", count: 2 },
    { topic: "lsb-idioms-phrases", count: 2 },
    { topic: "lsb-one-word-substitution", count: 1 },
    { topic: "lsb-voice-narration", count: 1 },
    { topic: "lsb-sentence-improvement", count: 1 },
    { topic: "lsb-sentence-rearrangement", count: 2 },
    { topic: "lsb-spelling", count: 1 },
  ],
};

/**
 * Facts must be right: awareness questions in generated Ladakh mocks always come from the checked bank.
 * Non-verbal questions are pictures, so they come from the bank too.
 */
export const LADAKH_BANK_ONLY = [...LADAKH_BLUEPRINT.awareness.map((s) => s.topic), "lsb-non-verbal-reasoning"];

export type ExamKey = "prelims" | "mains" | "ladakh";
export type ExamSection = { key: string; name: string; questions: number; marks: number; minutes: number };

/**
 * Everything the mock engine needs per exam track. "combined" papers have one timer for the whole paper and free
 * movement between sections; the others time each section separately. "options" is the number of choices per question.
 */
export const EXAMS: Record<
  ExamKey,
  { name: string; sections: ExamSection[]; blueprint: Record<string, Slot[]>; bankOnly: string[]; dir: string; options: number; combinedMinutes?: number }
> = {
  prelims: { name: "Prelims", sections: MOCK_SECTIONS, blueprint: BLUEPRINT, bankOnly: BANK_ONLY_SETS, dir: "mocks", options: 5 },
  mains: { name: "Mains", sections: MAINS_SECTIONS, blueprint: MAINS_BLUEPRINT, bankOnly: MAINS_BANK_ONLY, dir: "mains-mocks", options: 5 },
  ladakh: {
    name: "Paper-I",
    sections: LADAKH_SECTIONS,
    blueprint: LADAKH_BLUEPRINT,
    bankOnly: LADAKH_BANK_ONLY,
    dir: "ladakh-mocks",
    options: 4,
    combinedMinutes: LADAKH_MINUTES,
  },
};

export const examKey = (v: unknown): ExamKey => (v === "mains" ? "mains" : v === "ladakh" ? "ladakh" : "prelims");

/** The exams a learner can prepare for, and the tracks (switch tabs) each one has. */
export const EXAM_FAMILIES = [
  { key: "jkbank", name: "J&K Bank PO", short: "J&K Bank PO", tracks: ["prelims", "mains"] as ExamKey[] },
  { key: "ladakh", name: "Ladakh SSB Graduate Level", short: "Ladakh SSB", tracks: ["ladakh"] as ExamKey[] },
] as const;
export type FamilyKey = (typeof EXAM_FAMILIES)[number]["key"];
export const familyOf = (exam: ExamKey): FamilyKey => (exam === "ladakh" ? "ladakh" : "jkbank");
export const familyKey = (v: unknown): FamilyKey => (v === "ladakh" ? "ladakh" : "jkbank");
