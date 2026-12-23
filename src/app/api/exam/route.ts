import { NextResponse } from "next/server";
import { EXAM_COOKIE } from "@/lib/exam";
import { examKey } from "@/lib/mock-plan";

/** Remembers the Prelims / Mains choice for this browser. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const exam = examKey(body.exam);
  const response = NextResponse.json({ exam });
  response.cookies.set(EXAM_COOKIE, exam, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
  return response;
}
