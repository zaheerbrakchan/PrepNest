import { redirect } from "next/navigation";
import Link from "next/link";
import { db,ensureSchema } from "@/lib/db";
import { BootstrapForm } from "@/components/bootstrap-form";
export const instant=false;
export default async function SetupPage(){await ensureSchema();const {rows}=await db.query("select count(*)::int as count from prepnest.profiles");if(rows[0].count>0)redirect("/login");return <main className="reset-screen"><section className="reset-card"><Link href="/login" className="brand"><span className="brand-mark">p</span> prepnest</Link><div className="eyebrow muted-eyebrow">LOCAL OWNER SETUP</div><h1>Create your admin account.</h1><p>This first account manages learning content and invites your private learners.</p><BootstrapForm/></section></main>}
