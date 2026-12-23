import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db, ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";

/** Any signed-in user changes their own password (the current one is required). */
export async function POST(request: Request) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    await ensureSchema();
    const body = await request.json().catch(() => ({}));
    const current = String(body.current || "");
    const next = String(body.next || "");
    if (next.length < 8 || next.length > 72) throw new Error("The new password needs 8–72 characters.");
    if (next === current) throw new Error("Choose a password different from the current one.");
    const { rows } = await db.query("select password_hash from prepnest.profiles where id=$1", [user.id]);
    if (!rows[0] || !(await bcrypt.compare(current, rows[0].password_hash))) throw new Error("Your current password isn't right.");
    await db.query("update prepnest.profiles set password_hash=$2,must_change_password=false where id=$1", [user.id, await bcrypt.hash(next, 12)]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't change the password" }, { status: 400 });
  }
}
