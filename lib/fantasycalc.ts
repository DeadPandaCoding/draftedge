import { normalizeName } from "./seed-data";
import type { Player } from "./types";

/**
 * FantasyCalc API client — free, no-auth source for consensus trade values.
 *
 * Endpoint: https://api.fantasycalc.com/values/current
 * Supports: redraft, 1QB/2QB, 8–16 teams, standard/half/full PPR.
 * Source: https://github.com/320james/ready-trade (MIT-licensed reference).
 *
 * We use this alongside our own VOR-based values so users see both a
 * projection-derived number and the community-consensus number.
 */

interface FantasyCalcPlayer {
  id: number;
  name: string;
  position: string;
  team?: string;
  sleeperId?: string;
  espnId?: string;
  yoe?: number;
}

export interface FantasyCalcEntry {
  player: FantasyCalcPlayer;
  value: number; // Raw top-level API value.
  overallRank: number;
  positionRank: number;
  trend30Day: number; // 30-day value change (positive = rising)
  redraftValue: number;
  combinedValue: number;
  starter: boolean;
  tier?: number;
}

export interface FantasyCalcSettings {
  tep?: boolean;
  numQbs: number;
  numTeams: number;
  ppr: number; // 0 | 0.5 | 1
}

// ── Rate limiting (token bucket) ────────────────────────────────────────
const RATE = { tokens: 10, refill: 1, last: Date.now(), available: 10 };

async function wait(): Promise<void> {
  const now = Date.now();
  const elapsed = (now - RATE.last) / 1000;
  RATE.available = Math.min(RATE.tokens, RATE.available + elapsed * RATE.refill);
  RATE.last = now;
  if (RATE.available < 1) {
    const ms = ((1 - RATE.available) / RATE.refill) * 1000;
    await new Promise((r) => setTimeout(r, ms));
    return wait();
  }
  RATE.available -= 1;
}

// ── In-memory cache (5 min TTL) ─────────────────────────────────────────
const CACHE_TTL = 5 * 60 * 1000;
const cache = new Map<string, { data: FantasyCalcEntry[]; ts: number }>();

function cacheKey(s: FantasyCalcSettings): string {
  return `red-${s.numQbs}qb-${s.numTeams}t-${s.ppr}-${Boolean(s.tep)}`;
}

// ── Fetch ───────────────────────────────────────────────────────────────
export async function fetchFantasyCalc(
  settings: FantasyCalcSettings,
): Promise<FantasyCalcEntry[]> {
  const key = cacheKey(settings);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL) return cached.data;

  await wait();

  const params = new URLSearchParams({
    isDynasty: "false",
    numQbs: String(settings.numQbs),
    numTeams: String(settings.numTeams),
    ppr: String(settings.ppr),
  });

  if (settings.tep) params.set("tep", "true");
  const res = await fetch(
    `https://api.fantasycalc.com/values/current?${params}`,
  );
  if (!res.ok) return []; // graceful degrade — never block the trade page

  const raw: unknown = await res.json();
  const entries: FantasyCalcEntry[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const player = item?.player;
    if (!player || typeof player.name !== "string" || typeof player.position !== "string"
      || !Number.isFinite(item.value) || item.value < 0) continue;
    entries.push({
      ...item,
      player: { ...player, sleeperId: providerId(player.sleeperId), espnId: providerId(player.espnId) },
    });
  }

  cache.set(key, { data: entries, ts: Date.now() });
  return entries;
}

/**
 * Normalize a FantasyCalc value to a 0–100 scale for display.
 * The raw values range ~1–10 000, so we scale relative to the max
 * in the fetched dataset.
 */
export function normalizeFCValue(raw: number, max: number): number {
  if (max <= 0) return 0;
  return Math.round((raw / max) * 100 * 10) / 10;
}

function providerId(id: unknown): string | undefined {
  if (typeof id !== "string" && typeof id !== "number") return undefined;
  return String(id).trim() || undefined;
}

export function fantasyCalcBoard(players: Player[], entries: FantasyCalcEntry[]) {
  const maxGlobalValue = entries.reduce((max, item) => Math.max(max, item.value), 0);
  const sleeper = new Map<string, FantasyCalcEntry>();
  const espn = new Map<string, FantasyCalcEntry>();
  const names = new Map<string, FantasyCalcEntry>();
  const nameKey = (name: string, pos: string) => normalizeName(name) + "|" + pos.toUpperCase();
  for (const item of entries) {
    const p = item.player;
    if (p.sleeperId) sleeper.set(p.sleeperId, item);
    if (p.espnId) espn.set(p.espnId, item);
    names.set(nameKey(p.name, p.position), item);
  }
  const fcValueMap = new Map<string, number>();
  const fcEntryMap = new Map<string, FantasyCalcEntry>();
  for (const p of players) {
    const item = sleeper.get(p.sleeperId ?? "") ?? espn.get(p.espnId ?? "") ?? names.get(nameKey(p.name, p.position));
    if (!item) continue;
    fcEntryMap.set(p.id, item);
    fcValueMap.set(p.id, normalizeFCValue(item.value, maxGlobalValue));
  }
  return { fcValueMap, fcEntryMap };
}
