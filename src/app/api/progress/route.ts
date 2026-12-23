import { NextResponse } from "next/server";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { markSection } from "@/lib/topic-progress";

/** The learner finished a section of a topic. The topic completes itself once every section is done. */
export async function POST(request: Request) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    await ensureSchema();
    const body = await request.json();
    const chapterId = String(body.chapter_id || "");
    const { rows } = await db.query("select 1 from prepnest.chapters where id::text=$1 and published", [chapterId]);
    if (!rows.length) return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    return NextResponse.json(await markSection(user.id, chapterId, String(body.section || "")));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Unable to save progress" }, { status: 400 });
  }
}
