import { api, ApiFailure, authenticated, privateJson, readBody, syncQuota } from "@/lib/api-security";
import { syncSleeperLeagues } from "@/lib/sleeper-sync";
import { sleeperLeagueId, sleeperUsername } from "@/lib/sync-input";
import { checkLeagueCapacity } from "@/lib/league-cap";

export function POST(request: Request) {
  return api("sleeper_sync", async () => {
    const { db, user } = await authenticated();
    const body = await readBody(request, { username: sleeperUsername, leagueId: sleeperLeagueId }, 512);
    await syncQuota(request, user.id, "league");
    let username = body.username;
    if (!username) {
      let query = db.from("user_leagues").select("sleeper_username").eq("user_id", user.id).eq("platform", "sleeper");
      if (body.leagueId) query = query.eq("platform_league_id", body.leagueId);
      const { data, error } = await query.order("last_synced_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw new ApiFailure(500, "league_lookup");
      username = data?.sleeper_username;
    }
    if (!username || !sleeperUsername.test(username)) throw new ApiFailure(400, "missing_account");
    const leagues = await syncSleeperLeagues(username, body.leagueId).catch(() => { throw new ApiFailure(502, "sleeper_fetch"); });
    await checkLeagueCapacity(db, user.id, "sleeper", leagues.map(l => l.platform_league_id));
    const { data, error } = await db.from("user_leagues").upsert(leagues.map(l => ({ ...l, user_id: user.id })),
      { onConflict: "user_id,platform,platform_league_id" }).select("*");
    if (error?.code === "P0003") throw new ApiFailure(409, "league_cap");
    if (error) throw new ApiFailure(500, "league_write");
    return privateJson({ leagues: data ?? [] });
  });
}
