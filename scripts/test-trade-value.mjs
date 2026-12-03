// Run with Node 24+: node --disable-warning=ExperimentalWarning scripts/test-trade-value.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && context.parentURL?.endsWith(".ts") && !specifier.endsWith(".ts"))
      return nextResolve(specifier + ".ts", context);
    return nextResolve(specifier, context);
  },
});
const { buildTradeValues, packageTradeValue, gradeTrade } = await import("../lib/trade-value.ts");
const { buildMatchupContext } = await import("../lib/matchup-context.ts");
const { buildSeedPlayers } = await import("../lib/seed-data.ts");
const { DEFAULT_ROSTER } = await import("../lib/league.ts");

// Use the reported Week 12 PPR snapshot for the three assets and season-only
// seed projections for the rest of the board. No live data needed in CI.
const snapshot = new Map([
  ["jamarr-chase", [3.2, 133.71]], ["chase-brown", [14.2, 90.62]], ["parker-washington", [58.8, 111.04]],
]);
const seed = buildSeedPlayers("ppr");
const { teamSchedules } = await import("../lib/nflverse.ts");
const game = (week, home_team, away_team, home_score = "", away_score = "") =>
  ({ season: "2026", game_type: "REG", week: String(week), home_team, away_team, home_score, away_score });
const schedules = teamSchedules([game(1, "A", "B", "35", "7"), game(2, "C", "B"), game(2, "D", "A")], 2026, 2);
assert(schedules.get("C").scheduleMultiplier > schedules.get("D").scheduleMultiplier);
const receiver = seed.find(p => p.position === "WR");
const samples = [
  { id: "high", actualPoints: 100 }, { id: "low", actualPoints: 50 },
  { id: "easy", actualPoints: 100, ...schedules.get("C") },
  { id: "hard", actualPoints: 100, ...schedules.get("D") },
  { id: "ended", actualPoints: 100, outForSeason: true },
  { id: "zero", actualPoints: 100, injuryStatus: "IR", rosProjection: 0 },
  { id: "return", actualPoints: 100, injuryStatus: "IR" },
].map(p => ({ ...receiver, team: p.id, remainingGames: 1, rosProjection: 15, usage: { games: 5 }, ...p }));
const sampleValues = buildTradeValues(samples, 12, new Map([["ended", 100], ["zero", 100]]));
assert(sampleValues.get("high") > sampleValues.get("low"));
assert(sampleValues.get("easy") > sampleValues.get("hard"));
assert.equal(sampleValues.get("ended"), 0);
assert.equal(sampleValues.get("zero"), 0);
assert(sampleValues.get("return") > 0);
const players = seed.map(p => {
  const row = snapshot.get(p.id);
  return row ? { ...p, adp: row[0], rosProjection: row[1], injuryStatus: null } : p;
});
const contexts = buildMatchupContext(players, 12);
const values = buildTradeValues(players, 12, undefined, DEFAULT_ROSTER, contexts);
const [chase, brown, washington] = [...snapshot.keys()].map(id => values.get(id));
assert(chase > brown && chase > washington);
const changedAdp = players.map((p, index) => ({ ...p, adp: index % 2 ? 1 : 999 }));
const changedContexts = buildMatchupContext(changedAdp, 12);
const market = new Map([...snapshot.keys()].map(id => [id, 70]));
for (const consensus of [undefined, market]) {
  assert.deepEqual(buildTradeValues(changedAdp, 12, consensus, DEFAULT_ROSTER, changedContexts),
    buildTradeValues(players, 12, consensus, DEFAULT_ROSTER, contexts));
}
const received = packageTradeValue([brown, washington], 1);
assert(received < chase);
assert.equal(packageTradeValue([washington, brown], 1), received);
assert.equal(packageTradeValue([65, 25], 1), 80);
assert(!["Clear win", "Slight edge"].includes(gradeTrade(received - chase, received + chase).label));
assert.equal(gradeTrade(.5, 3.5).label, "Fair trade");
for (const [a, b] of [[[60], [61]], [[65, 25], [80]]]) {
  const left = packageTradeValue(a, b.length), right = packageTradeValue(b, a.length);
  assert.equal(gradeTrade(left - right, left + right).label, "Fair trade");
}
assert(packageTradeValue([75, 45], 1) > chase);
assert.equal(gradeTrade(10, 10, false).label, "Add players to both sides");
assert.equal(contexts.get("chase-brown").rosPoints, 90.62);
const missing = players.find(p => p.projection > 0 && !snapshot.has(p.id));
assert.equal(contexts.get(missing.id).rosPoints, missing.projection * (7 - Number(missing.bye >= 12 && missing.bye <= 18)) / 17);
const seedValues = buildTradeValues(seed);
assert.deepEqual(seedValues, buildTradeValues(seed, 12, undefined, DEFAULT_ROSTER, buildMatchupContext(seed)));
const qb = [...players].filter(p => p.position === "QB").sort((a,b) => b.projection-a.projection)[0];
const superflex = buildTradeValues(players, 12, undefined, { ...DEFAULT_ROSTER, superflex: 1 }, contexts);
assert(superflex.get(qb.id) >= values.get(qb.id));
console.log("Passed trade spread, ROS horizon, package, grade, roster, and seed parity checks.");

const { optimalStarters, starterImpact, suggestTrades, teamVerdict } = await import("../lib/trade-recommendations.ts");
const slots = { qb: 1, rb: 1, wr: 0, te: 0, flex: 1, superflex: 1, k: 0, def: 0 };
const player = (id, position, weekProjection) => ({ id, position, weekProjection, bye: 9 });
const mine = [player("qb1", "QB", 22), player("qb2", "QB", 20), player("rb1", "RB", 12), player("wr1", "WR", 15), player("wr2", "WR", 11)];
const target = player("rb2", "RB", 15.6);
const rosterValues = new Map([...mine, target].map(p => [p.id, 50]));
assert.deepEqual([...optimalStarters(mine, slots, 8).values()], [22, 12, 15, 20]);
assert.deepEqual(starterImpact(mine, [target], [mine[4]], slots, 8), { delta: 3.6, slot: "RB1" });
assert.equal(starterImpact(mine, [target], [target], slots, 8), null);
assert.equal(gradeTrade(0, 100).label, "Fair trade");
assert.equal(teamVerdict(0, 100, 3.6), "Slight edge");
assert.deepEqual(suggestTrades(mine, [{ id: "empty", name: "Empty", players: [] }], slots, rosterValues, 8), []);
const partner = { id: "p", name: "Partner", players: [target, player("rb3", "RB", 18), player("rb4", "RB", 19), player("qb3", "QB", 23), player("qb4", "QB", 21)] };
assert.ok(suggestTrades(mine, [partner], slots, rosterValues, 8).some(s => s.receive.id === target.id));
console.log("Passed weekly starter, team verdict, and suggestion checks.");
