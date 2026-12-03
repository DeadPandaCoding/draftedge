import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSupabaseServer } from "./supabase/server";

const ttl = 15 * 60;
export const recoveryCookie = "draftedge-recovery";

function signature(sessionId: string, expires: number) {
  const key = process.env.RECOVERY_SIGNING_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return key && createHmac("sha256", key).update("draftedge-recovery:" + sessionId + ":" + expires).digest("hex");
}

// Supabase's token-hash verification can produce an "otp" session. Only issue
// this session-bound proof after the provider verifies the specific recovery OTP.
export function recoveryProof(sessionId: string) {
  const expires = Math.floor(Date.now() / 1000) + ttl;
  const mac = signature(sessionId, expires);
  return mac ? { name: recoveryCookie, value: expires + "." + mac, maxAge: ttl,
    path: "/reset-password", httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const } : null;
}

export async function requireRecoverySession() {
  const db = await getSupabaseServer();
  if (!db) redirect("/signin");
  const { data } = await db.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.session_id) redirect("/signin");
  const now = Math.floor(Date.now() / 1000);
  const recentRecovery = claims.amr?.some(entry => typeof entry !== "string" &&
    String(entry.method) === "recovery" && entry.timestamp <= now && entry.timestamp >= now - ttl);
  if (!recentRecovery) {
    const token = (await cookies()).get(recoveryCookie)?.value;
    const match = token?.match(/^(\d{10})\.([a-f0-9]{64})$/);
    const expires = Number(match?.[1]);
    const expected = match && signature(claims.session_id, expires);
    if (!expected || expires < now || expires > now + ttl ||
      !timingSafeEqual(Buffer.from(expected), Buffer.from(match![2]))) redirect("/signin");
  }
  const { data: { user } } = await db.auth.getUser();
  if (!user || user.id !== claims.sub) redirect("/signin");
  return db;
}
