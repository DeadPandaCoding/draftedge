import { recoveryProof } from "@/lib/recovery-session";
import { NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getSupabaseServer } from "@/lib/supabase/server";

const EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

/** Returns a safe internal path (with query string), or null for an unsafe target. */
function safeNextPath(next: string | null, origin: string): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  if (Array.from(next).some(char => char.charCodeAt(0) < 32)) return null;
  const destination = new URL(next, origin);
  return destination.origin === origin && !destination.pathname.startsWith("//") ? `${destination.pathname}${destination.search}` : null;
}

/**
 * Completes PKCE and email confirmation flows, persists their session in
 * cookies, and redirects into the app.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const nextPath = safeNextPath(searchParams.get("next"), origin);
  const destination = new URL(nextPath ?? "/home", origin);

  const supabase = await getSupabaseServer();
  if (supabase && code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && rawType === "recovery") destination.pathname = "/reset-password";
    if (!error) return NextResponse.redirect(destination, { headers: { "Cache-Control": "private, no-store" } });
  } else if (supabase && tokenHash && rawType && EMAIL_OTP_TYPES.has(rawType as EmailOtpType)) {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: rawType as EmailOtpType,
    });
    if (!error && rawType === "recovery" && data.session) {
      const { data: verified } = await supabase.auth.getClaims(data.session.access_token);
      const proof = verified?.claims.session_id && recoveryProof(verified.claims.session_id);
      if (proof) {
        const response = NextResponse.redirect(new URL("/reset-password", origin), { headers: { "Cache-Control": "private, no-store" } });
        response.cookies.set(proof);
        return response;
      }
    } else if (!error) return NextResponse.redirect(destination, { headers: { "Cache-Control": "private, no-store" } });
  }

  const failure = new URL("/signin", origin);
  failure.searchParams.set("error", "auth_callback_failed");
  if (nextPath) failure.searchParams.set("next", nextPath);
  return NextResponse.redirect(failure, { headers: { "Cache-Control": "private, no-store" } });
}
