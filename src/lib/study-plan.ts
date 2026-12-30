import type { ExamKey } from "@/lib/mock-plan";

/** One day of a fixed exam plan: topics to learn (by slug), and optionally a full paper to take. */
export type PlanDay = { topics: string[]; mock?: "full" | "section"; note?: string };
export type StudyPlan = { start: string; title: string; days: PlanDay[] };

/**
 * RBI Grade A Phase I (18 Jan 2027): 19 days from 30 Dec 2026.
 * Order: General Awareness first each day (RBI-specific, 50 marks), then one reasoning and one quant/DI topic, English most days.
 * Paper II (essay, précis) from day 11. Full papers from day 10, every other day; the last two days are revision only.
 */
const RBI: StudyPlan = {
  start: "2026-12-30",
  title: "RBI Grade A · 19-day plan",
  days: [
    { topics: ["rga-rbi-organisation", "rga-rbi-monetary-policy", "rga-inequality", "rga-simplification-approximation", "rga-error-spotting"] },
    { topics: ["rga-mpc-2026", "rga-syllogism", "rga-number-series", "rga-fillers"] },
    { topics: ["rga-banking-basics", "rga-banking-terms", "rga-seating-arrangement", "rga-quadratic-equations", "rga-reading-comprehension"] },
    { topics: ["rga-rbi-regulation-2026", "rga-puzzles", "rga-percentage", "rga-ratio-proportion", "rga-cloze-test"] },
    { topics: ["rga-current-affairs-2026", "rga-coding-decoding", "rga-blood-relations", "rga-table-di", "rga-sentence-improvement"] },
    { topics: ["rga-schemes-2026", "rga-financial-inclusion-schemes", "rga-advanced-puzzles", "rga-average", "rga-profit-loss", "rga-para-jumbles"] },
    { topics: ["rga-budget-survey", "rga-indian-economy", "rga-direction-distance", "rga-order-ranking", "rga-bar-line-di", "rga-vocabulary"] },
    { topics: ["rga-financial-institutions", "rga-financial-markets", "rga-advanced-seating", "rga-interest", "rga-time-work"], mock: "section", note: "Take one section test in your weakest section." },
    { topics: ["rga-digital-payments", "rga-banking-laws", "rga-alphanumeric-series", "rga-data-sufficiency", "rga-pie-di", "rga-word-swap", "rga-misspelt-words"] },
    { topics: ["rga-reports-indices", "rga-caselet-di"], mock: "full", note: "First full paper. Read every solution you got wrong." },
    { topics: ["rga-international-organisations", "rga-static-gk", "rga-input-output", "rga-time-speed-distance", "rga-mixture-alligation", "rga-sentence-connectors", "rga-essay-writing"], note: "Paper II starts today: write one essay in 20 minutes." },
    { topics: ["rga-science-tech", "rga-critical-reasoning", "rga-statement-based", "rga-missing-di", "rga-quantity-comparison", "rga-phrase-replacement"], mock: "full" },
    { topics: ["rga-current-affairs-2026", "rga-ages", "rga-mensuration", "rga-data-interpretation", "rga-odd-sentence-out", "rga-precis-writing"], note: "Current affairs gets its last update around now: read it again." },
    { topics: ["rga-mpc-2026", "rga-rbi-regulation-2026", "rga-miscellaneous-reasoning", "rga-advanced-logic", "rga-data-sufficiency-quant", "rga-word-usage"], mock: "full" },
    { topics: ["rga-number-system", "rga-permutation-combination", "rga-probability", "rga-arithmetic-word-problems", "rga-match-the-columns", "rga-advanced-rc"], note: "Last new topics. From tomorrow it is practice and revision." },
    { topics: ["rga-schemes-2026", "rga-budget-survey", "rga-puzzles", "rga-seating-arrangement"], mock: "full", note: "Drill your three weakest topics after the paper." },
    { topics: ["rga-banking-terms", "rga-financial-institutions", "rga-table-di", "rga-bar-line-di", "rga-essay-writing"], mock: "full", note: "Write one essay and one précis, timed, like the real Paper II." },
    { topics: ["rga-current-affairs-2026", "rga-mpc-2026", "rga-static-gk"], note: "Revision only: trick book and mistake notebook. No new topics." },
    { topics: ["rga-current-affairs-2026"], note: "Light day. Skim the trick book, check your admit card and sleep early." },
  ],
};

const PLANS: Partial<Record<ExamKey, StudyPlan>> = { rbi: RBI };

export function studyPlanFor(exam: ExamKey) {
  return PLANS[exam] ?? null;
}
