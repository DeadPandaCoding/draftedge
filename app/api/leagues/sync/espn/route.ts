import { api, ApiFailure, authenticated, privateJson, readBody, syncQuota } from "@/lib/api-security";
import { syncEspnLeague } from "@/lib/espn-sync";
import { espnFields } from "@/lib/sync-input";

export function POST(request: Request) {
  return api("espn_sync", async () => {
    const { db, user } = await authenticated();
    const { leagueId, teamId, season, espnS2, swid } = await readBody(request, espnFields, 8192);
    if (!leagueId || Boolean(swid) !== Boolean(espnS2)) throw new ApiFailure(400, "invalid_account");
    await syncQuota(request, user.id, "league");
    const result = await syncEspnLeague({ leagueId, teamId, season, espnS2, swid })
      .catch(() => { throw new ApiFailure(502, "espn_fetch"); });
    if (result.needsTeamSelection) return privateJson({ teams: result.teams, needsTeamSelection: true });
    const { data, error } = await db.from("user_leagues").upsert({ ...result.league, user_id: user.id },
      { onConflict: "user_id,platform,platform_league_id" }).select("*").single();
    if (error) throw new ApiFailure(500, "league_write");
    return privateJson({ league: data, teams: result.teams });
  });
}
