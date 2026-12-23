import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { startAttempt, startPreparedAttempt } from "@/lib/quiz";
import { mistakes, reviewTopics } from "@/lib/review";
import { currentExam } from "@/lib/exam";

/**
 * Review sets the learner starts whenever they like:
 *  - "quick":    10 questions mixed from finished topics, longest-unpractised first
 *  - "mistakes": retry questions from the mistake notebook (all topics, or one topic)
 * Generous time (about 2 minutes a question): this is for remembering, not for speed.
 */
export async function POST(request: Request) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    await ensureSchema();
    const body = await request.json().catch(() => ({}));
    const exam = await currentExam();

    if (body.mode === "mistakes") {
      const chapterId = typeof body.chapterId === "string" && /^[0-9a-f-]{36}$/i.test(body.chapterId) ? body.chapterId : undefined;
      const list = (await mistakes(user.id, exam, chapterId)).slice(0, 15);
      if (!list.length) throw new Error("No mistakes to retry here. Nice work!");
      return NextResponse.json(
        await startPreparedAttempt(
          user.id,
          {
            title: chapterId ? `${list[0].chapter} · Retry mistakes` : "Retry my mistakes",
            chapterIds: [...new Set(list.map((m) => m.chapter_id))],
            minutes: Math.max(5, list.length * 2),
            settings: { negative_marking: 0, exam, review: true },
            ai: false,
          },
          list.map((m) => ({
            prompt: m.prompt,
            passage: m.passage,
            options: m.options,
            answer: m.correct_answer,
            explanation: m.explanation,
            steps: m.solution_steps,
            shortcut: m.shortcut,
            difficulty: m.difficulty,
            diagram: m.diagram,
            figure: m.figure,
            topic: m.slug,
            source_type: m.source_type,
          })),
        ),
      );
    }

    const topics = await reviewTopics(user.id, exam);
    if (!topics.length) throw new Error("Practise a topic first; then it shows up in quick review.");
    return NextResponse.json(
      await startAttempt(
        user.id,
        topics.slice(0, 4).map((t) => t.id),
        { title: "Quick review", question_count: 10, time_limit_minutes: 20, negative_marking: 0, focus: "mistakes", exam, review: true },
      ),
    );
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not start the review" }, { status: 400 });
  }
}
