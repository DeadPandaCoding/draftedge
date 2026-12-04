export const HOUR = 3_600_000;

/** The latest local 6am boundary also works before 6am and across DST. */
export function morningCutoff(now: Date) {
  const cutoff = new Date(now);
  cutoff.setHours(6, 0, 0, 0);
  if (cutoff > now) cutoff.setDate(cutoff.getDate() - 1);
  return cutoff.getTime();
}

export function isLeagueStale(lastSync: string, now = new Date()) {
  return Date.parse(lastSync) < Math.max(now.getTime() - 12 * HOUR, morningCutoff(now));
}

const attempted = new Map<string, string>();
export async function refreshOnce(key: string, syncedAt: string, refresh: () => Promise<void>, now = new Date()) {
  if (!isLeagueStale(syncedAt, now)) return;
  const marker = morningCutoff(now) + "/" + syncedAt;
  const run = async () => {
    if (attempted.get(key) === marker) return;
    try { if (localStorage.getItem(key) === marker) return; } catch { /* storage is optional */ }
    attempted.set(key, marker);
    try { localStorage.setItem(key, marker); } catch { /* deduplicate in memory */ }
    await refresh();
    try { localStorage.setItem(key + ".completed", marker); } catch { /* storage is optional */ }
  };
  if (typeof navigator !== "undefined" && navigator.locks) await navigator.locks.request(key, run);
  else await run();
}
