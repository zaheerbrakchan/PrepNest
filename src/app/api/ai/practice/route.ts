import { NextResponse } from "next/server";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { AiError, generateQuestions, reserveAi } from "@/lib/ai";
import { startPreparedAttempt } from "@/lib/quiz";
import { pruneAiAttempts } from "@/lib/mock";
import type { Lesson } from "@/lib/content";

export const maxDuration = 120;

/**
 * Fresh AI questions for one topic, started straight away as a practice set.
 * They live only inside this attempt (for the solutions page) and are never added to the shared question bank.
 */
export async function POST(request: Request) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    await ensureSchema();
    const body = await request.json();
    const chapterId = String(body.chapterId);
    const difficulty = ["easy", "medium", "hard"].includes(body.difficulty) ? body.difficulty : "mixed";
    const count = Math.min(Math.max(Number(body.count) || 10, 3), 15);
    const { rows } = await db.query(
      "select c.id,c.title,c.slug,c.lesson,s.name subject from prepnest.chapters c join prepnest.subjects s on s.id=c.subject_id where c.id=$1",
      [chapterId],
    );
    const c = rows[0];
    if (!c) throw new AiError("Topic not found.", 404);
    const l = c.lesson as Lesson;
    const summary = [l.what_is_it?.[0], ...(l.question_patterns ?? []).map((p) => p.name)].filter(Boolean).join(" | ");
    const { rows: existing } = await db.query("select prompt from prepnest.questions where chapter_id=$1 order by random() limit 40", [chapterId]);
    await reserveAi(user.id, "practice", chapterId, `${count} ${difficulty}`);
    const questions = await generateQuestions({ subject: c.subject, title: c.title, slug: c.slug, summary }, difficulty, count, existing.map((r) => r.prompt));
    if (!questions.length) throw new AiError("Couldn't make usable questions this time. Please try again.");
    await pruneAiAttempts();
    const minutes = Math.max(5, Math.round(questions.length * 0.75));
    const attempt = await startPreparedAttempt(
      user.id,
      { title: `${c.title} · Fresh set`, chapterIds: [c.id], minutes, settings: { difficulty, negative_marking: 0.25 } },
      questions.map((q) => ({ ...q, topic: c.slug })),
    );
    return NextResponse.json({ id: attempt.id });
  } catch (e) {
    const status = e instanceof AiError ? e.status : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't generate questions" }, { status });
  }
}
