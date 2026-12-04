import { ApiFailure, type authenticated } from "./api-security";

/** Allow re-syncs at capacity; the insert trigger also serializes racing requests. */
export async function checkLeagueCapacity(db: Awaited<ReturnType<typeof authenticated>>["db"], userId: string,
  platform: "sleeper" | "espn", requested: string[]) {
  const { data, error } = await db.from("user_leagues").select("platform,platform_league_id").eq("user_id", userId);
  if (error) throw new ApiFailure(500, "league_lookup");
  const keys = new Set(data.map(row => row.platform + ":" + row.platform_league_id));
  for (const id of requested) keys.add(platform + ":" + id);
  if (keys.size > 3) throw new ApiFailure(409, "league_cap");
}
