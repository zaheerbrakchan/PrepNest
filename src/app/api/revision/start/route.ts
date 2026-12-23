import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { startAttempt, startPreparedAttempt } from "@/lib/quiz";
import { mockMistakes, weaknessReport } from "@/lib/revision";
import { examKey } from "@/lib/mock-plan";

/**
 * Revision sets built from the learner's weak topics:
 *  - "topic":    10 questions from one weak topic, questions they got wrong before first
 *  - "mistakes": redo the questions they got wrong or skipped in their mocks
 *  - "test":     a timed revision test mixing all weak topics
 */
export async function POST(request: Request) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    await ensureSchema();
    const body = await request.json().catch(() => ({}));
    const exam = examKey(body.exam);
    const report = await weaknessReport(user.id, exam);
    if (!report.weak.length) throw new Error("No weak topics found yet. Take a mock test first.");
    const weakIds = report.weak.map((w) => w.chapterId).filter((x): x is string => Boolean(x));

    if (body.mode === "topic") {
      const topic = report.weak.find((w) => w.chapterId === body.chapterId);
      if (!topic?.chapterId) throw new Error("That topic isn't in your revision plan.");
      return NextResponse.json(
        await startAttempt(user.id, [topic.chapterId], {
          title: `${topic.title} · Revision`,
          question_count: 10,
          time_limit_minutes: 8,
          negative_marking: 0.25,
          focus: "mistakes",
          exam,
        }),
      );
    }

    if (body.mode === "mistakes") {
      const rows = await mockMistakes(user.id, report.weak.map((w) => w.slug), 20, exam);
      if (!rows.length) throw new Error("No mock mistakes to redo in these topics.");
      return NextResponse.json(
        await startPreparedAttempt(
          user.id,
          { title: "Redo my mock mistakes", chapterIds: weakIds, minutes: Math.max(5, Math.ceil(rows.length * 0.75)), settings: { negative_marking: 0.25, exam }, ai: false },
          rows,
        ),
      );
    }

    // Revision test: all weak topics together, at exam pace (about 35 seconds a question; 54 in Ladakh Paper-I).
    return NextResponse.json(
      await startAttempt(user.id, weakIds, {
        title: "Revision test",
        question_count: 20,
        time_limit_minutes: exam === "ladakh" ? 18 : 12,
        negative_marking: 0.25,
        focus: "mistakes",
        revision: true,
        exam,
      }),
    );
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not start revision" }, { status: 400 });
  }
}
