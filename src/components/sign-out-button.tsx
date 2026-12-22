"use client";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
export function SignOutButton() { const router = useRouter(); return <button className="icon-button" aria-label="Sign out" title="Sign out" onClick={async () => { await fetch("/api/auth/logout",{method:"POST"}); router.replace("/login"); router.refresh(); }}><LogOut size={16}/></button>; }
