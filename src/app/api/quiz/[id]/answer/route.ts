import { NextResponse } from "next/server";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { submitAttempt } from "@/lib/quiz";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const { id } = await params;
  const body = await request.json();
  const client = await db.connect();
  try {
    await ensureSchema();
    await client.query("begin");
    const { rows } = await client.query(
      "select status,deadline_at,kind,current_section,settings,now()>deadline_at as over from prepnest.quiz_attempts where id=$1 and user_id=$2 for update",
      [id, user.id],
    );
    const attempt = rows[0];
    if (!attempt || attempt.status !== "in_progress") {
      await client.query("rollback");
      return NextResponse.json({ error: "Attempt unavailable" }, { status: 409 });
    }
    const isMock = attempt.kind !== "practice";
    if (attempt.deadline_at && attempt.over) {
      await client.query("rollback");
      // A mock moves on to its next section; a practice set is simply over.
      if (isMock) return NextResponse.json({ error: "Time for this section is over", sectionOver: true }, { status: 410 });
      await submitAttempt(user.id, id);
      return NextResponse.json({ error: "Time expired" }, { status: 410 });
    }
    // A combined-timer paper (Ladakh Paper-I) has one timed section, "all", covering every question.
    const timedKey = isMock ? attempt.settings.sections?.[attempt.current_section]?.key : null;
    const section = timedKey === "all" ? null : timedKey;
    const { rowCount } = await client.query(
      "update prepnest.quiz_attempt_items set user_answer=$3,marked_for_review=$4 where attempt_id=$1 and position=$2 and ($5::text is null or section=$5)",
      [id, body.position, body.answer ?? null, Boolean(body.marked), section ?? null],
    );
    if (!rowCount) throw new Error(isMock ? "That question is not in the current section" : "Question unavailable");
    await client.query("commit");
    return NextResponse.json({ ok: true });
  } catch (e) {
    await client.query("rollback").catch(() => {});
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not save answer" }, { status: 400 });
  } finally {
    client.release();
  }
}
