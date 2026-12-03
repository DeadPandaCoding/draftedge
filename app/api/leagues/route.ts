import { api, ApiFailure, authenticated, checkQuery, privateJson } from "@/lib/api-security";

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
