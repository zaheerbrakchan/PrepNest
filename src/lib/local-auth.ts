import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { db, ensureSchema } from "@/lib/db";
const cookieName="prepnest_session";
function key(){const secret=process.env.SESSION_SECRET;if(!secret)throw new Error("SESSION_SECRET is missing from .env.local");return new TextEncoder().encode(secret)}
export type LocalUser={id:string;email:string;display_name:string;role:"admin"|"learner"};
export async function verifySessionToken(token:string){try{const {payload}=await jwtVerify(token,key());return typeof payload.sub==="string"?payload.sub:null}catch{return null}}
export async function sessionUser():Promise<LocalUser|null>{const token=(await cookies()).get(cookieName)?.value;if(!token)return null;try{const id=await verifySessionToken(token);if(!id)return null;await ensureSchema();const {rows}=await db.query("select id,email,display_name,role from prepnest.profiles where id=$1",[id]);return rows[0]||null}catch{return null}}
export async function setSession(user:LocalUser){const token=await new SignJWT({email:user.email,role:user.role}).setProtectedHeader({alg:"HS256"}).setSubject(user.id).setIssuedAt().setExpirationTime("14d").sign(key());(await cookies()).set(cookieName,token,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:60*60*24*14})}
export async function clearSession(){(await cookies()).delete(cookieName)}
