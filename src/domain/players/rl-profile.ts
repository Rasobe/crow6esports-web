export const PLAYLISTS = ["1v1", "2v2", "3v3"] as const;
export type Playlist = (typeof PLAYLISTS)[number];

const TIERS = ["bronze", "silver", "gold", "platinum", "diamond", "champion", "grand_champion"];

/** De menor a mayor, con sus tres divisiones; el último es Supersonic Legend. */
export const RL_RANKS = [
  ...TIERS.flatMap((tier) => [1, 2, 3].map((division) => `${tier}_${division}`)),
  "supersonic_legend",
] as const;
export type RlRank = string;

export const isRlRank = (value: string): value is RlRank =>
  (RL_RANKS as readonly string[]).includes(value);

/** Rango que el propio jugador declara: no está verificado. */
export interface DeclaredRank {
  playlist: Playlist;
  rank: RlRank;
  updatedAt: string;
}

const TRACKER_HOSTS = new Set(["rocketleague.tracker.network", "tracker.gg"]);
const TRACKER_PATH = /^\/rocket-league\/profile\/([a-z]+)\/([^/?#\s]{1,100})/;

/**
 * El perfil de RL Tracker reducido a su forma canónica (sin /overview, parámetros ni barra
 * final). Null si no es un perfil de Rocket League de RL Tracker.
 */
export function normalizeTrackerUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !TRACKER_HOSTS.has(url.hostname)) return null;
  const match = TRACKER_PATH.exec(url.pathname);
  if (!match) return null;
  const [, platform, id] = match;
  return `https://${url.hostname}/rocket-league/profile/${platform}/${id}`;
}
