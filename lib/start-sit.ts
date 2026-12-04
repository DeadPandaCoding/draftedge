import type { Player } from "./types";
import type { SyncedSleeperLeague } from "./sleeper-sync";

export function weeklyRival(league: SyncedSleeperLeague | null, week: number | null | undefined,
  players: Player[], points: (p: Player) => number | null) {
  const mine = league?.rosters.find(r => r.is_user);
  if (!week || !mine?.opponent_id || mine.matchup_week !== week) return null;
  const rival = league?.rosters.find(r => r.owner_id === mine.opponent_id);
  if (!rival) return null;
  const ids = new Map<string, Player>();
  for (const p of players) {
    ids.set(p.sleeperId ?? p.id, p);
    if (p.espnId) ids.set("espn:" + p.espnId, p);
  }
  const total = (starters: string[]) => {
    if (!starters.length) return null;
    let sum = 0;
    for (const id of starters.filter(id => id !== "0")) {
      const p = ids.get(id);
      const score = p && points(p);
      if (score == null) return null;
      sum += score;
    }
    return sum;
  };
  const home = total(mine.starters), away = total(rival.starters);
  const gap = home != null && away != null ? home - away : null;
  return { rival, home, away, gap };
}

/** Use recent scoring pace only as a tiebreaker for otherwise close weekly options. */
export function matchupLean(a: Player, b: Player, aScore: number, bScore: number, gap: number | null) {
  if (gap == null || Math.abs(gap) < 10 || Math.abs(aScore - bScore) > 1) return null;
  const pace = (p: Player) => p.usage?.games && p.actualPoints != null ? p.actualPoints / p.usage.games : p.weeklyAvg;
  const signalA = gap < 0 ? aScore - pace(a) : pace(a);
  const signalB = gap < 0 ? bScore - pace(b) : pace(b);
  if (signalA === signalB) return null;
  return { player: signalA > signalB ? a : b, reason: gap < 0
    ? "Trailing by 10+ projected points. Among close options, favor the larger projected lift over scoring pace."
    : "Favored by 10+ projected points. Among close options, favor the stronger scoring pace." };
}
