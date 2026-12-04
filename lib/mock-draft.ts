import { DEFAULT_ROSTER, hasRosterSlots, rosterFromPositions } from "./league";
import { buildTradeValues } from "./trade-value";
import type { SyncedSleeperLeague } from "./sleeper-sync";
import type { Player, RosterTemplate } from "./types";
import { RANKINGS } from "./rankings-data";

export function leagueSlots(league: SyncedSleeperLeague | null) {
  const slots = rosterFromPositions(league?.roster_positions);
  return hasRosterSlots(slots) ? slots : DEFAULT_ROSTER;
}

export function receptionBonus(league: SyncedSleeperLeague | null) {
  return Number(league?.scoring_settings?.bonus_rec_te ?? (league?.te_premium ? .5 : 0));
}

const standard = new Map(RANKINGS.standard.map(row => [row[0], row[8]]));
const catches = new Map(RANKINGS.ppr.map(row => [row[0], Math.max(0, row[8] - (standard.get(row[0]) ?? row[8]))]));

export function premiumBoard(players: Player[], bonus: number) {
  if (!bonus) return players;
  return players.map(p => {
    if (p.position !== "TE") return p;
    const perGame = p.usage?.games ? p.usage.receptions / p.usage.games : (catches.get(p.name) ?? 0) / 17;
    const weekly = perGame * bonus;
    return { ...p, projection: p.projection + weekly * 17, weeklyAvg: p.weeklyAvg + weekly,
      actualPoints: p.actualPoints == null ? undefined : p.actualPoints + (p.usage?.receptions ?? 0) * bonus,
      weekProjection: p.weekProjection == null ? undefined : p.weekProjection + (p.weekProjection > 0 ? weekly : 0),
      rosProjection: p.rosProjection == null ? undefined : p.rosProjection + (p.rosProjection > 0
        ? bonus * (p.rosReceptions ?? perGame * (p.remainingGames ?? (p.projection > 0 ? 17 * p.rosProjection / p.projection : 0))) : 0) };
  });
}

export function draftBoard(players: Player[], teams: number, roster: RosterTemplate) {
  const values = buildTradeValues(players, teams, undefined, roster);
  const sorted = [...players].sort((a,b) => (values.get(b.id) ?? 0) - (values.get(a.id) ?? 0) || a.rank - b.rank);
  const counts = new Map<string, number>();
  return sorted.map((p, index) => {
    const positionRank = (counts.get(p.position) ?? 0) + 1;
    counts.set(p.position, positionRank);
    return { ...p, rank: index + 1, positionRank, tier: Math.min(5, 1 + Math.floor(index / teams)) };
  });
}
