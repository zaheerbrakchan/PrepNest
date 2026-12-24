import { cookies } from "next/headers";
import { EXAM_FAMILIES, EXAMS, examKey, familyOf, type ExamKey } from "@/lib/mock-plan";

/**
 * Which exam the app is focused on (J&K Bank PO Prelims / Mains, Ladakh SSB Paper-I, RBI Grade A Phase I).
 * Every learner can prepare for all of them; the menu at the top right picks one and a cookie remembers it.
 */
export const EXAM_COOKIE = "pn_exam";

export async function currentExam(): Promise<ExamKey> {
  return examKey((await cookies()).get(EXAM_COOKIE)?.value);
}

/** Every exam, grouped for the exam menu. */
export function examMenu() {
  return EXAM_FAMILIES.map((f) => ({ key: f.key, short: f.short, tracks: f.tracks.map((t) => ({ key: t, label: EXAMS[t].name })) }));
}

/** "J&K Bank PO" + "Prelims", or "Ladakh SSB" + "Paper-I": for page headings. */
export function examTitle(exam: ExamKey) {
  const family = EXAM_FAMILIES.find((f) => f.key === familyOf(exam))!;
  return { family: family.short, stage: EXAMS[exam].name, full: `${family.short} · ${EXAMS[exam].name}` };
}

/**
 * SQL for the exam an attempt belongs to: mocks and revision sets store it in settings;
 * practice sets take it from their topic's subject.
 */
export function attemptExamSql(a = "a") {
  return `coalesce(${a}.settings->>'exam',(select s_.track from prepnest.chapters c_ join prepnest.subjects s_ on s_.id=c_.subject_id where c_.id=any(${a}.chapter_ids) limit 1),'prelims')`;
}
