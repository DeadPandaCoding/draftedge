import { syncSleeperLeagues, type SyncedSleeperLeague } from "./sleeper-sync";
import { syncEspnLeague } from "./espn-sync";
import { HOUR } from "./morning-sync";

export function cronAuthorized(request: Request, secret: string | undefined) {
  return Boolean(secret && request.headers.get("authorization") === `Bearer ${secret}`);
}

export type Connection = Pick<SyncedSleeperLeague, "platform" | "platform_league_id" | "platform_user_id" |
  "sleeper_username" | "espn_requires_credentials" | "needs_user_refresh" | "last_synced_at"> & { id: string };

export async function refreshConnections(
  page: (before: string, after: string | null, active: boolean) => Promise<Connection[]>,
  save: (row: Connection, changes: Partial<SyncedSleeperLeague>) => Promise<boolean>,
  providers = { sleeper: syncSleeperLeagues, espn: syncEspnLeague },
) {
  const start = Date.now();
  const cutoff = new Date(start - 12 * HOUR).toISOString();
  const metrics = { refreshed: 0, skippedPrivate: 0, failed: 0, durationMs: 0 };
  for (const active of [true, false]) {
    let cursor: string | null = null;
    for (;;) {
      const rows = await page(cutoff, cursor, active);
      if (!rows.length) break;
      for (let i = 0; i < rows.length; i += 3) {
        await Promise.all(rows.slice(i, i + 3).map(async row => {
          try {
            if (row.platform === "espn" && row.espn_requires_credentials !== false) {
              metrics.skippedPrivate++;
              if (!row.needs_user_refresh && Date.parse(row.last_synced_at) < start - 24 * HOUR)
                await save(row, { needs_user_refresh: true });
              return;
            }
            let snapshot: SyncedSleeperLeague | undefined;
            if (row.platform === "sleeper" && row.sleeper_username) {
              [snapshot] = await providers.sleeper(row.sleeper_username, row.platform_league_id);
            } else if (row.platform === "espn") {
              const result = await providers.espn({ leagueId: row.platform_league_id, teamId: row.platform_user_id });
              if (!result.needsTeamSelection) snapshot = result.league;
            }
            if (!snapshot || snapshot.platform_league_id !== row.platform_league_id) throw new Error("Incomplete sync");
            if (await save(row, snapshot)) metrics.refreshed++;
          } catch { metrics.failed++; }
        }));
      }
      cursor = rows[rows.length - 1].id;
    }
  }
  metrics.durationMs = Date.now() - start;
  return metrics;
}
