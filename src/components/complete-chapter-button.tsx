"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
export function CompleteChapterButton({chapterId,initial}:{chapterId:string;initial:boolean}) { const [done,setDone]=useState(initial); const [busy,setBusy]=useState(false); const router=useRouter(); async function toggle(){setBusy(true);const response=await fetch("/api/progress",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chapter_id:chapterId,status:done?"in_progress":"completed"})});if(response.ok){setDone(!done);router.refresh();}setBusy(false);} return <button className={`complete-button ${done?"is-done":""}`} disabled={busy} onClick={toggle}><CheckCircle2 size={17}/>{busy?"Saving…":done?"Completed · mark in progress":"Mark lesson complete"}</button>; }
