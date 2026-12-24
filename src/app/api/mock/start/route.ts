import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { AiError } from "@/lib/ai";
import { mockUnlock, startAiMock, startBankMock, startDefaultMock } from "@/lib/mock";
import { db } from "@/lib/db";
import { EXAMS, examKey } from "@/lib/mock-plan";

// Writing a fresh AI paper takes a minute or two.
export const maxDuration = 300;

/**
 * Starts a mock test:
 *  - { mockId }                 a saved mock paper
 *  - { bank: true, exam }       a new full paper built from the question bank
 *  - { bank: true, exam, section } a timed section test built from the question bank
 *  - { ai: true, exam }         a fresh paper written by the tutor
 */
export async function POST(request: Request) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    await ensureSchema();
    const body = await request.json().catch(() => ({}));
    // Which stage this mock belongs to decides which syllabus must be complete.
    const exam =
      body.ai || body.bank
        ? examKey(body.exam)
        : examKey((await db.query("select exam from prepnest.mock_tests where id=$1", [String(body.mockId)])).rows[0]?.exam);
    const lock = await mockUnlock(user.id, user.role, exam);
    if (!lock.unlocked) {
      return NextResponse.json({ error: `These mock tests open after you complete all ${EXAMS[exam].name} topics (${lock.done}/${lock.total} done).` }, { status: 403 });
    }
    const attempt = body.bank
      ? await startBankMock(user.id, exam, body.section ? String(body.section) : undefined)
      : body.ai
        ? await startAiMock(user.id, exam)
        : await startDefaultMock(user.id, String(body.mockId));
    return NextResponse.json(attempt);
  } catch (e) {
    const status = e instanceof AiError ? e.status : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not start the mock test" }, { status });
  }
}
