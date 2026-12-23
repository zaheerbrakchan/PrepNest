import bcrypt from "bcryptjs";
import type { Pool } from "pg";

/**
 * The one admin account, created on every start if it doesn't exist yet (safe to repeat).
 * Set ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME to choose it. Without them, the built-in default below is used,
 * and the app makes the admin change that password at the first sign-in (a default password is public knowledge).
 * The password is stored only as a bcrypt hash and is never overwritten afterwards, so a password changed in the
 * app stays changed. To recover a forgotten password, set ADMIN_PASSWORD_RESET=true (with ADMIN_PASSWORD) for one start.
 * Everyone else is a learner (they sign up themselves, or the admin adds them).
 */
export const DEFAULT_ADMIN = { email: "admin@prepnest.app", password: "PrepNest@2026", name: "Admin" };

export async function seedAdmin(db: Pool) {
  const fromEnv = Boolean(String(process.env.ADMIN_EMAIL || "").trim() && process.env.ADMIN_PASSWORD);
  const email = (fromEnv ? String(process.env.ADMIN_EMAIL) : DEFAULT_ADMIN.email).trim().toLowerCase();
  const password = fromEnv ? String(process.env.ADMIN_PASSWORD) : DEFAULT_ADMIN.password;
  if (!email.includes("@") || password.length < 8) {
    console.warn("[prepnest] ADMIN_EMAIL / ADMIN_PASSWORD are invalid (password needs 8+ characters). Admin not created.");
    return;
  }
  const name = String(process.env.ADMIN_NAME || "").trim() || (fromEnv ? email.split("@")[0] : DEFAULT_ADMIN.name);
  const reset = /^(1|true|yes)$/i.test(String(process.env.ADMIN_PASSWORD_RESET || ""));

  // Only create the default admin when there is no admin at all (never a second admin next to a real one).
  const { rows: admins } = await db.query("select id,email from prepnest.profiles where role='admin'");
  const { rows } = await db.query("select id,role from prepnest.profiles where email=$1", [email]);
  if (!rows.length) {
    if (admins.length) {
      // Settings now name the admin: the built-in default admin (if that is the one that exists) becomes this account.
      const builtIn = admins.find((x) => x.email === DEFAULT_ADMIN.email);
      if (fromEnv && builtIn) {
        await db.query("update prepnest.profiles set email=$2,display_name=$3,password_hash=$4,must_change_password=false where id=$1", [
          builtIn.id,
          email,
          name,
          await bcrypt.hash(password, 12),
        ]);
        console.info(`[prepnest] Default admin replaced by ${email} from the settings.`);
      } else if (fromEnv) {
        console.warn(`[prepnest] An admin (${admins[0].email}) already exists, so ${email} was not added as a second admin.`);
      }
      return;
    }
    await db.query(
      "insert into prepnest.profiles(email,display_name,role,password_hash,must_change_password) values($1,$2,'admin',$3,$4) on conflict(email) do nothing",
      [email, name, await bcrypt.hash(password, 12), !fromEnv],
    );
    console.info(`[prepnest] Admin account created for ${email}${fromEnv ? "" : " (default password: change it at first sign-in)"}.`);
    return;
  }
  if (rows[0].role !== "admin") await db.query("update prepnest.profiles set role='admin' where id=$1", [rows[0].id]);
  if (reset) {
    await db.query("update prepnest.profiles set password_hash=$2,must_change_password=$3 where id=$1", [rows[0].id, await bcrypt.hash(password, 12), !fromEnv]);
    console.info("[prepnest] Admin password reset. Remove ADMIN_PASSWORD_RESET now.");
  }
}

/** Learner self sign-up is on unless ALLOW_SIGNUP=false. */
export const signupAllowed = () => !/^(0|false|no|off)$/i.test(String(process.env.ALLOW_SIGNUP ?? "true"));
