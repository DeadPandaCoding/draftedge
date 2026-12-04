import { api, ApiFailure, authenticated, checkQuery, privateJson, readBody, syncQuota } from "@/lib/api-security";
import { syncSleeperLeagues } from "@/lib/sleeper-sync";
import { syncEspnLeague } from "@/lib/espn-sync";
import { HOUR } from "@/lib/morning-sync";

export function PATCH(request: Request) {
  return api("league_activate", async () => {
    const { db, user } = await authenticated();
    const { id } = await readBody(request, { id: /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i }, 128);
    if (!id) throw new ApiFailure(400, "missing_id");
    const { error } = await db.rpc("set_active_league", { target: id });
    if (error) throw new ApiFailure(error.code === "P0002" ? 400 : 500, "league_activate");
    const { data: row, error: lookupError } = await db.from("user_leagues").select("*").eq("user_id", user.id).eq("id", id).single();
    if (lookupError) throw new ApiFailure(500, "league_lookup");
    if (Date.parse(row.last_synced_at) < Date.now() - 12 * HOUR && (row.platform === "sleeper" || row.espn_requires_credentials === false)) {
      try {
        await syncQuota(request, user.id, "league");
        const snapshot = row.platform === "sleeper"
          ? (await syncSleeperLeagues(row.sleeper_username, row.platform_league_id))[0]
          : (await syncEspnLeague({ leagueId: row.platform_league_id, teamId: row.platform_user_id })).league;
        const { error: writeError } = await db.from("user_leagues").update(snapshot)
          .eq("user_id", user.id).eq("id", id).eq("last_synced_at", row.last_synced_at);
        if (writeError) throw new Error("league_write");
      } catch { return privateJson({ active: id, refreshPending: true }); }
    }
    return privateJson({ active: id });
  });
}

export function GET(request: Request) {
  return api("league_list", async () => {
    checkQuery(request);
    const { db, user } = await authenticated();
    const { data, error } = await db.from("user_leagues").select("*").eq("user_id", user.id).order("last_synced_at", { ascending: false });
    if (error) throw new ApiFailure(500, "league_lookup");
    // Older ESPN snapshots used an owner identifier that can equal SWID.
    const leagues = (data ?? []).map(league => league.platform === "espn" && Array.isArray(league.rosters)
      ? { ...league, rosters: league.rosters.map((roster: Record<string, unknown>, index: number) => ({ ...roster,
          owner_id: typeof roster.owner_id === "string" && /^\d{1,8}$/.test(roster.owner_id) ? roster.owner_id : "team-" + index,
        })) }
      : league);
    return privateJson({ leagues });
  });
}

export function DELETE(request: Request) {
  return api("league_disconnect", async () => {
    const id = checkQuery(request, { id: /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i }).get("id");
    if (!id) throw new ApiFailure(400, "missing_id");
    const { db, user } = await authenticated();
    const { error } = await db.from("user_leagues").delete().eq("id", id).eq("user_id", user.id);
    if (error) throw new ApiFailure(500, "league_delete");
    return privateJson({ deleted: true });
  });
}
