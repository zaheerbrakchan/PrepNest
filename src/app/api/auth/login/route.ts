import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db, ensureSchema } from "@/lib/db";
import { setSession, type LocalUser } from "@/lib/local-auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    await ensureSchema();
    const body = await request.json().catch(() => ({}));
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    // At most 10 tries per email and 30 per address every 15 minutes, to stop password guessing.
    const wait = rateLimit(`login:${email}`, 10, 900) || rateLimit(`login-ip:${clientIp(request)}`, 30, 900);
    if (wait) return NextResponse.json({ error: `Too many attempts. Try again in ${Math.ceil(wait / 60)} minute(s).` }, { status: 429 });
    const { rows } = await db.query("select id,email,display_name,role,password_hash from prepnest.profiles where email=$1", [email]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    await setSession(user as LocalUser);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Unable to sign in." }, { status: 500 });
  }
}
