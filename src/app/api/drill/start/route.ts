import { NextResponse } from "next/server";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { startAttempt } from "@/lib/quiz";
import { EXAMS, NEGATIVE_FRACTION, examKey } from "@/lib/mock-plan";

/** Seconds per question in the real paper, so a drill runs at exam pace. */
const PACE: Record<string, number> = { prelims: 36, mains: 45, ladakh: 54, rbi: 48 };

/**
 * A quick topic drill: 10 questions from one topic at exam pace with exam marking.
 * Questions the learner got wrong before come first, then ones they have not seen.
 */
export async function POST(request: Request) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    await ensureSchema();
    const body = await request.json().catch(() => ({}));
    const { rows } = await db.query(
      "select c.id,c.title,s.track from prepnest.chapters c join prepnest.subjects s on s.id=c.subject_id where c.id=$1 and c.published and s.published and s.kind<>'descriptive'",
      [String(body.chapterId ?? "")],
    );
    const c = rows[0];
    if (!c) throw new Error("Topic not found");
    const exam = examKey(c.track);
    const count = 10;
    return NextResponse.json(
      await startAttempt(user.id, [c.id], {
        title: `${c.title} · Quick drill`,
        question_count: count,
        time_limit_minutes: Math.ceil((count * PACE[exam]) / 60),
        negative_marking: EXAMS[exam].negative ?? NEGATIVE_FRACTION,
        focus: "mistakes",
        drill: true,
        exam,
      }),
    );
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not start the drill" }, { status: 400 });
  }
}
