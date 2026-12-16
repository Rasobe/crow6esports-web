export const PLAYLISTS = ["1v1", "2v2", "3v3"] as const;
export type Playlist = (typeof PLAYLISTS)[number];

export const isPlaylist = (value: string): value is Playlist =>
  (PLAYLISTS as readonly string[]).includes(value);

const TIERS = ["bronze", "silver", "gold", "platinum", "diamond", "champion", "grand_champion"];

/** De menor a mayor, con sus tres divisiones; el último es Supersonic Legend. */
export const RL_RANKS = [
  ...TIERS.flatMap((tier) => [1, 2, 3].map((division) => `${tier}_${division}`)),
  "supersonic_legend",
] as const;
export type RlRank = string;

export const isRlRank = (value: string): value is RlRank =>
  (RL_RANKS as readonly string[]).includes(value);

/** True si `rank` está por encima de `cap` (Bronce I es el más bajo). */
export const isAboveRank = (rank: RlRank, cap: RlRank): boolean =>
  RL_RANKS.indexOf(rank as (typeof RL_RANKS)[number]) >
  RL_RANKS.indexOf(cap as (typeof RL_RANKS)[number]);

/** Peak que el propio jugador declara en un modo; el staff lo verifica aparte (rank-review). */
export interface DeclaredRank {
  playlist: Playlist;
  rank: RlRank;
  /** MMR del peak; null en los rangos declarados antes de pedirlo. */
  mmr: number | null;
  updatedAt: string;
}

/** Límites del MMR que se acepta; el más alto de la escena ronda los 2.500. */
export const MMR_MIN = 0;
export const MMR_MAX = 3000;

/** El MMR escrito en el formulario, o null si no es un entero dentro de los límites. */
export function parseMmr(raw: string): number | null {
  const value = raw.trim();
  if (!/^\d{1,4}$/.test(value)) return null;
  const mmr = Number(value);
  return mmr >= MMR_MIN && mmr <= MMR_MAX ? mmr : null;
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
