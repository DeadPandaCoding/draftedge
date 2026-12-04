import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith(".") && context.parentURL?.endsWith(".ts") && !specifier.endsWith(".ts"))
    return next(specifier + ".ts", context);
  return next(specifier, context);
} });

const { cronAuthorized, refreshConnections } = await import("../lib/cron-leagues.ts");
const { refreshOnce, isLeagueStale, HOUR } = await import("../lib/morning-sync.ts");
const req = new Request("https://example.test", { headers: { Authorization: "Bearer example" } });
assert(cronAuthorized(req, "example"));
assert(!cronAuthorized(req, undefined));
assert(!cronAuthorized(req, "wrong"));
assert(!cronAuthorized(new Request(req.url), "example"));

const old = new Date(Date.now() - 25 * HOUR).toISOString();
const row = { platform: "espn", platform_user_id: "1", espn_requires_credentials: false, last_synced_at: old };
const rows = [
  { ...row, id: "1", platform_league_id: "100", platform: "sleeper", sleeper_username: "test" },
  { ...row, id: "2", platform_league_id: "200" },
  { ...row, id: "3", platform_league_id: "300", espn_requires_credentials: true },
  { ...row, id: "4", platform_league_id: "400" },
  { ...row, id: "5", platform_league_id: "500", espn_requires_credentials: null },
];
const originalFetch = globalThis.fetch;
const requests = [];
globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  requests.push(url.href);
  if (url.pathname.endsWith("/state/nfl")) return Response.json({ week: 6, season: "2027", season_type: "regular" });
  assert.equal(options.cache, "no-store");
  assert(!new Headers(options.headers).has("cookie"));
  if (url.pathname.endsWith("/user/test")) return Response.json({ user_id: "7" });
  if (url.pathname.includes("/leagues/nfl/")) return Response.json([{ league_id: "100", season: "2027", settings: { type: 0 },
    roster_positions: ["WR"], scoring_settings: { rec: 1 }, total_rosters: 1 }]);
  if (url.pathname.endsWith("/users")) return Response.json([{ user_id: "7", display_name: "Test" }]);
  if (url.pathname.endsWith("/rosters")) return Response.json([{ roster_id: 1, owner_id: "7", starters: ["11"], players: ["11"] },
    { roster_id: 2, owner_id: "8", starters: ["12"], players: ["12"] }]);
  if (url.pathname.endsWith("/matchups/6")) return Response.json([{ roster_id: 1, matchup_id: 3, starters: ["11"] },
    { roster_id: 2, matchup_id: 3, starters: ["12"] }]);
  if (url.pathname.endsWith("/drafts")) return Response.json([]);
  if (url.pathname.endsWith("/ffl")) return Response.json({ currentSeasonId: 2027, currentSeason: { currentScoringPeriod: { id: 6 } } });
  if (url.pathname.endsWith("/leagues/400")) return new Response(null, { status: 500 });
  if (url.pathname.endsWith("/seasons/2027/segments/0/leagues/200")) {
    assert.equal(url.searchParams.get("scoringPeriodId"), "6");
    for (const view of ["mTeam", "mRoster", "mSettings", "mMatchup"]) assert(url.searchParams.getAll("view").includes(view));
    return Response.json({ id: 200, seasonId: 2027, scoringPeriodId: 6, schedule: [{ matchupPeriodId: 6, home: {teamId: 1}, away: {teamId: 2} }],
      settings: { scoringSettings: { scoringItems: [{ statId: 53, points: 1 }] }, rosterSettings: { lineupSlotCounts: { 4: 1 } } },
      teams: [{ id: 1, roster: { entries: [{ playerId: 23, lineupSlotId: 4 }] } }] });
  }
  if (url.pathname.endsWith(".csv")) return new Response("espn_id,sleeper_id\n23,11");
  throw new Error("Unexpected request");
};
try {
  const saves = new Map();
  const metrics = await refreshConnections(async (cutoff, cursor, active) =>
    rows.filter(r => active === (r.id === "2") && r.last_synced_at < cutoff && (!cursor || r.id > cursor)).slice(0, 3),
  async (r, changes) => { saves.set(r.id, changes); return true; });
  assert.equal(metrics.refreshed, 2);
  assert.equal(metrics.failed, 1);
  assert.equal(metrics.skippedPrivate, 2);
  for (const id of ["1", "2"]) {
    const league = saves.get(id);
    assert.deepEqual(league.rosters[0].starters, ["11"]);
    assert(league.rosters[0].is_user);
    assert.deepEqual(league.roster_positions, ["WR"]);
    assert.equal(league.scoring_format, "PPR");
    assert(league.last_synced_at > old);
  }
  assert.equal(saves.get("2").scoring_period_id, 6);
  assert.equal(saves.get("2").rosters[0].opponent_id, "2");
  assert.equal(saves.get("1").rosters[0].opponent_id, "8");
  assert.deepEqual(saves.get("3"), { needs_user_refresh: true });
  assert.deepEqual(saves.get("5"), { needs_user_refresh: true });
  assert(!requests.some(url => /leagues\/(300|500)/.test(url)));
} finally { globalThis.fetch = originalFetch; }

const morning = new Date(2026, 11, 3, 7);
const before = new Date(2026, 11, 3, 5, 59).toISOString();
assert(isLeagueStale(before, morning));
assert(!isLeagueStale(new Date(2026, 11, 3, 6).toISOString(), morning));
let calls = 0;
const refresh = async () => { calls++; throw new Error("quota"); };
await Promise.allSettled(Array.from({ length: 5 }, () => refreshOnce("test-league", before, refresh, morning)));
assert.equal(calls, 1);
await refreshOnce("test-league", before, async () => { calls++; }, new Date(2026, 11, 4, 7));
assert.equal(calls, 2);
console.log("Passed morning sync authorization, provider refresh, private skip, failure isolation, cutoff and deduplication tests.");
