import { rankForMmr, type MmrCutoffs } from "./mmr-ranks";
import { REJECTION_REASON_MAX, type RankReviewStatus } from "./rank-review";
import {
  isRlRank,
  normalizeTrackerUrl,
  parseMmr,
  PLAYLISTS,
  type DeclaredRank,
  type Playlist,
  type RlRank,
} from "./rl-profile";

/** Lo que el staff ve y cambia de un jugador desde el panel (Jugadores). */

/** `none`: nunca ha enviado sus rangos. */
export const PLAYER_STATUS_FILTERS = ["all", "pending", "verified", "rejected", "none"] as const;
export type PlayerStatusFilter = (typeof PLAYER_STATUS_FILTERS)[number];

export const isPlayerStatusFilter = (value: unknown): value is PlayerStatusFilter =>
  typeof value === "string" && (PLAYER_STATUS_FILTERS as readonly string[]).includes(value);

export const PLAYER_SEARCH_MAX = 64;
export const DISPLAY_NAME_MAX = 64;

export interface AdminPlayerSummary {
  userId: string;
  publicId: string;
  displayName: string;
  avatarUrl: string | null;
  trackerUrl: string | null;
  createdAt: string;
  /** Null si nunca ha enviado sus rangos. */
  reviewStatus: RankReviewStatus | null;
  ranks: DeclaredRank[];
}

export interface AdminPlayerReview {
  status: RankReviewStatus;
  submittedAt: string;
  reviewedAt: string | null;
  /** Email de quien la decidió. */
  reviewedBy: string | null;
  reason: string | null;
}

export interface AdminPlayerTournament {
  slug: string;
  name: string;
  status: string;
  startsAt: string;
  entryName: string;
}

export const PLAYER_ADMIN_ACTIONS = ["profile", "ranks", "review"] as const;
export type PlayerAdminAction = (typeof PLAYER_ADMIN_ACTIONS)[number];

/** Un cambio del staff, con el antes y el después tal como lo guardó la base de datos. */
export interface PlayerAdminLogEntry {
  id: number;
  actor: string;
  action: PlayerAdminAction;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AdminPlayerDetail extends AdminPlayerSummary {
  review: AdminPlayerReview | null;
  tournaments: AdminPlayerTournament[];
  log: PlayerAdminLogEntry[];
}

export interface RankInput {
  playlist: Playlist;
  rank: RlRank;
  mmr: number | null;
}

/**
 * Los peaks del formulario del staff (`rank_2v2`, `mmr_2v2`…). El staff puede poner el rango, el
 * MMR o los dos: con solo el MMR, el rango sale de la tabla de cortes, como cuando lo pone el
 * jugador. Un modo sin nada se borra. Null si algo no es válido.
 */
export function parseRankForm(
  fields: Readonly<Record<string, string | undefined>>,
  cutoffs: MmrCutoffs,
): RankInput[] | null {
  const ranks: RankInput[] = [];
  for (const playlist of PLAYLISTS) {
    const rawRank = fields[`rank_${playlist}`]?.trim() ?? "";
    const rawMmr = fields[`mmr_${playlist}`]?.trim() ?? "";
    const mmr = rawMmr ? parseMmr(rawMmr) : null;
    if (rawMmr && mmr === null) return null;
    if (rawRank && !isRlRank(rawRank)) return null;
    if (!rawRank && mmr === null) continue;
    ranks.push({ playlist, rank: rawRank || rankForMmr(cutoffs, playlist, mmr!), mmr });
  }
  return ranks;
}

export interface PlayerProfileInput {
  displayName: string;
  trackerUrl: string | null;
}

export type PlayerProfileError = "invalid_name" | "invalid_tracker";

/** Nombre y enlace de RL Tracker (vacío lo quita), limpios; o qué está mal. */
export function parsePlayerProfile(
  displayName: string,
  trackerUrl: string,
): PlayerProfileInput | PlayerProfileError {
  const name = displayName.trim().replace(/\s+/g, " ");
  if (!name || name.length > DISPLAY_NAME_MAX) return "invalid_name";
  const rawUrl = trackerUrl.trim();
  const tracker = rawUrl ? normalizeTrackerUrl(rawUrl) : null;
  if (rawUrl && !tracker) return "invalid_tracker";
  return { displayName: name, trackerUrl: tracker };
}

/** El motivo, obligatorio al rechazar; null en el resto. */
export function reviewReason(
  status: RankReviewStatus,
  raw: string,
): string | null | "reason_required" | "invalid" {
  if (status !== "rejected") return null;
  const reason = raw.trim();
  if (!reason) return "reason_required";
  return reason.length > REJECTION_REASON_MAX ? "invalid" : reason;
}
