export const sleeperUsername = /^[A-Za-z0-9_]{1,64}$/;
export const sleeperLeagueId = /^[0-9]{1,24}$/;
export const espnFields = {
  leagueId: /^[0-9]{1,12}$/, season: /^20[0-9]{2}$/, teamId: /^[0-9]{1,8}$/,
  espnS2: /^[\x21-\x2b\x2d-\x3a\x3c-\x7e]{1,4096}$/,
  swid: /^(?:\{[a-fA-F0-9-]{36}\}|[a-fA-F0-9-]{36})$/,
};
