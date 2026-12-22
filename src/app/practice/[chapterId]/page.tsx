import { redirect } from "next/navigation";
import { db,ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { PracticeSetup } from "@/components/practice-setup";
export const instant=false;
export default async function PracticePage({params}:{params:Promise<{chapterId:string}>}){const {chapterId}=await params;await ensureSchema();const user=await sessionUser();if(!user)redirect("/login");const {rows}=await db.query("select title from prepnest.chapters where id=$1 and published=true",[chapterId]);if(!rows[0])redirect("/subjects");return <main className="practice-page"><PracticeSetup chapterId={chapterId} title={rows[0].title}/></main>}
