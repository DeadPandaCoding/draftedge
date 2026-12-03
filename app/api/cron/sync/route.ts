import { api, ApiFailure, checkQuery, privateJson } from "@/lib/api-security";
import { SCORING_FORMATS } from "@/lib/types";
import { NextRequest } from "next/server";
import { GET as getPlayers } from "@/app/api/players/route";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Scheduled sync endpoint.
 *
 * GET and POST require the CRON_SECRET bearer token. Each run builds the fresh
 * player board for all scoring formats and stores the complete response in
 * `projections_snapshots`. The public player API serves those snapshots between
 * scheduled runs.
 *
 * Env vars required:
 *   SUPABASE_SERVICE_ROLE_KEY — to write snapshots (bypasses RLS).
 *   CRON_SECRET              — Vercel sends this as `Authorization: Bearer …`.
 *   VERCEL_URL               — auto-set by Vercel; used for the loopback fetch.
 *                              Falls back to localhost:3000 in dev.
 */


function isAuthorized(req: Request): boolean {
  // Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`.
  const auth = req.headers.get("authorization");
  const secret = process.env.CRON_SECRET;
  return Boolean(secret && auth === `Bearer ${secret}`);
}

interface SyncResult {
  scoring: string;
  playerCount: number;
  snapshotId?: string;
  error?: string;
}

async function runSync(): Promise<Response> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    throw new ApiFailure(503, "cron_unavailable");
  }

  const results: SyncResult[] = [];

  for (const scoring of SCORING_FORMATS) {
    try {
      // Invoke the protected handler in-process so deployment protection cannot
      // intercept an HTTP loopback request from this Vercel function.
      const request = new NextRequest(
        `http://localhost/api/players?scoring=${scoring}&refresh=1`,
        { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } },
      );
      const res = await getPlayers(request);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as {
        players: unknown[];
        source: "live" | "seed";
        generatedAt: number;
        weeklyRankingsUpdated?: string;
      };
      if (!Array.isArray(body.players) || body.players.length === 0 || body.source !== "live") {
        throw new Error("Live player data unavailable; keeping the previous snapshot.");
      }

      // Insert a new snapshot row (history, not upsert).
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (admin as any)
        .from("projections_snapshots")
        .insert({
          scoring,
          player_count: body.players?.length ?? 0,
          data: body,
        })
        .select("id")
        .single();

      if (error) throw error;
      results.push({
        scoring,
        playerCount: body.players?.length ?? 0,
        snapshotId: data?.id ?? undefined,
      });
    } catch {
      results.push({
        scoring,
        playerCount: 0,
        error: crypto.randomUUID(),
      });
    }
  }

  if (results.some(result => result.error)) throw new ApiFailure(502, "snapshot_write_or_refresh");
  return privateJson({
    ok: results.every((r) => !r.error),
    synced: results,
    timestamp: new Date().toISOString(),
  });
}

export function GET(req: Request) {
  return api("cron_sync", async () => {
    if (!isAuthorized(req)) throw new ApiFailure(401, "cron_denied");
    checkQuery(req);
    if (req.body) throw new ApiFailure(400, "unexpected_body");
    return runSync();
  });
}

export const POST = GET;
