import { buildSeedPlayers } from "./seed-data";

export function topPlayers() {
  return buildSeedPlayers("ppr").sort((a, b) => a.rank - b.rank).slice(0, 50);
}
