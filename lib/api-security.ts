import { NextResponse } from "next/server";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { getSupabaseAdmin } from "./supabase/admin";
import { getSupabaseServer } from "./supabase/server";

const messages: Record<number, string> = {
  409: "You can connect up to three leagues across Sleeper and ESPN. Disconnect a league or enter a specific Sleeper league ID.",
  400: "Invalid request.", 401: "Sign in required.", 403: "Request denied.",
  413: "Request is too large.", 415: "JSON is required.", 429: "Sync limit reached. Try again later.",
  500: "The request could not be completed.", 502: "The provider could not complete the sync.",
  503: "Service temporarily unavailable.",
};

export class ApiFailure extends Error {
  constructor(readonly status: number, readonly event: string) { super(event); }
}

export function privateJson(body: unknown) {
  return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
}

export async function api(route: string, action: () => Promise<Response>) {
  try { return await action(); }
  catch (err) {
    const status = err instanceof ApiFailure ? err.status : 500;
    const code = crypto.randomUUID();
    console.warn({ route, status, code, event: err instanceof ApiFailure ? err.event : "request_failed" });
    return NextResponse.json({ error: messages[status], code }, { status, headers: {
      "Cache-Control": "private, no-store", ...(status === 429 ? { "Retry-After": "3600" } : {}),
    } });
  }
}

export function checkQuery(request: Request, schema: Record<string, RegExp> = {}) {
  const { search, searchParams } = new URL(request.url);
  if (search.length > 512 || (request.method !== "POST" && request.body)) throw new ApiFailure(400, "invalid_request");
  for (const [key, value] of searchParams) {
    if (!Object.hasOwn(schema, key) || !schema[key].test(value) || searchParams.getAll(key).length !== 1)
      throw new ApiFailure(400, "invalid_query");
  }
  return searchParams;
}

export async function readBody(request: Request, schema: Record<string, RegExp>, limit: number): Promise<Record<string, string | undefined>> {
  checkQuery(request);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    throw new ApiFailure(415, "content_type");
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) throw new ApiFailure(403, "origin_mismatch");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiFailure(400, "missing_body");
  const buffer = new Uint8Array(limit);
  let size = 0;
  if (Number(request.headers.get("content-length")) > limit) {
    await reader.cancel(); throw new ApiFailure(413, "body_limit");
  }
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (size + value.length > limit) { await reader.cancel(); throw new ApiFailure(413, "body_limit"); }
    buffer.set(value, size); size += value.length;
  }
  let body: unknown;
  try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, size))); }
  catch { throw new ApiFailure(400, "invalid_json"); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiFailure(400, "invalid_object");
  for (const [key, value] of Object.entries(body)) {
    if (!Object.hasOwn(schema, key) || typeof value !== "string" || !schema[key].test(value))
      throw new ApiFailure(400, "invalid_field");
  }
  return body as Record<string, string>;
}

export async function authenticated() {
  const db = await getSupabaseServer();
  if (!db) throw new ApiFailure(503, "auth_unavailable");
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) throw new ApiFailure(401, "auth_required");
  return { db, user: data.user };
}

// Only trust the platform-set address on Vercel. Other hosts share a conservative bucket.
export async function syncQuota(request: Request, principal: string, kind: "league" | "refresh") {
  const admin = getSupabaseAdmin();
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!admin || !secret) throw new ApiFailure(503, "quota_unavailable");
  const ip = process.env.VERCEL === "1" ? request.headers.get("x-real-ip") : null;
  const ipHash = createHmac("sha256", secret).update(ip && isIP(ip) ? ip : "shared").digest("hex");
  const { error } = await admin.rpc("consume_sync_quota", { principal, ip_hash: ipHash, kind });
  if (error) throw new ApiFailure(error.code === "DQ429" ? 429 : 503, error.code === "DQ429" ? "quota_reached" : "quota_unavailable");
}
