import { redirect } from "next/navigation";
import { db,ensureSchema } from "@/lib/db";
import { sessionUser } from "@/lib/local-auth";
import { AdminManager } from "@/components/admin-manager";
export const instant=false;
export default async function AdminPage(){await ensureSchema();const user=await sessionUser();if(!user)redirect("/login");if(user.role!=="admin")redirect("/dashboard");const [{rows:subjects},{rows:chapters},{rows:members}]=await Promise.all([db.query("select id,name,slug,description,color,published from prepnest.subjects order by position"),db.query("select c.id,c.subject_id,c.title,c.description,c.lesson,c.day_number,c.estimated_minutes,c.published,count(q.id)::int as question_count from prepnest.chapters c left join prepnest.questions q on q.chapter_id=c.id group by c.id order by c.position"),db.query("select id,display_name,role from prepnest.profiles order by created_at")]);const list=subjects.map(s=>({...s,chapters:chapters.filter(c=>c.subject_id===s.id).map(c=>({...c,questions:Array.from({length:c.question_count},(_,i)=>({id:String(i)}))}))}));return <AdminManager initial={list} members={members}/>}
