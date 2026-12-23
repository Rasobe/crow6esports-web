import type { ConductIncident } from "./player-conduct";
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

/** `none`: nunca ha enviado sus rangos. `banned`: con un veto de torneos en vigor. */
export const PLAYER_STATUS_FILTERS = [
  "all",
  "pending",
  "verified",
  "rejected",
  "none",
  "banned",
] as const;
export type PlayerStatusFilter = (typeof PLAYER_STATUS_FILTERS)[number];

export const isPlayerStatusFilter = (value: unknown): value is PlayerStatusFilter =>
  typeof value === "string" && (PLAYER_STATUS_FILTERS as readonly string[]).includes(value);

/** `newest`: los últimos en registrarse primero. `mmr`: el peak más alto primero. */
export const PLAYER_SORTS = ["newest", "mmr"] as const;
export type PlayerSort = (typeof PLAYER_SORTS)[number];

export const isPlayerSort = (value: unknown): value is PlayerSort =>
  typeof value === "string" && (PLAYER_SORTS as readonly string[]).includes(value);

export const PLAYER_SEARCH_MAX = 64;
export const DISPLAY_NAME_MAX = 64;

export const PLAYER_NOTE_MAX = 1000;
export const BAN_REASON_MIN = 3;
export const BAN_REASON_MAX = 300;

export interface AdminPlayerTeam {
  id: string;
  name: string;
  tag: string;
  isCaptain: boolean;
  /** False si está en el equipo como staff. */
  plays: boolean;
}

/** Veto de los torneos: no puede jugar los que empiecen antes de `endsAt`. */
export interface TournamentBan {
  reason: string;
  /** Email de quien lo puso. */
  bannedBy: string;
  bannedAt: string;
  /** Null: hasta que el staff lo quite. */
  endsAt: string | null;
}

export const isBanActive = (ban: Pick<TournamentBan, "endsAt">, now: Date): boolean =>
  ban.endsAt === null || new Date(ban.endsAt).getTime() > now.getTime();

/** Una nota interna: solo la ve el staff. */
export interface PlayerNote {
  id: number;
  author: string;
  body: string;
  createdAt: string;
}

/** Quien la escribió o el superadmin. */
export const canDeleteNote = (
  note: Pick<PlayerNote, "author">,
  staff: { email: string; isSuperadmin: boolean },
): boolean => staff.isSuperadmin || note.author === staff.email;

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
  teams: AdminPlayerTeam[];
  /** El último veto, aunque ya haya terminado; null si no tiene. */
  ban: TournamentBan | null;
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

export const PLAYER_ADMIN_ACTIONS = ["profile", "ranks", "review", "ban", "unban"] as const;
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
  /** Inscripciones en torneos que aún no han empezado. */
  openEntries: AdminPlayerTournament[];
  incidents: ConductIncident[];
  notes: PlayerNote[];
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

/** El texto de una nota, limpio; null si está vacío o es demasiado largo. */
export function parseNote(raw: string): string | null {
  const body = raw.trim();
  return body && body.length <= PLAYER_NOTE_MAX ? body : null;
}

/** El motivo de un veto, obligatorio; null si no es válido. */
export function parseBanReason(raw: string): string | null {
  const reason = raw.trim();
  return reason.length >= BAN_REASON_MIN && reason.length <= BAN_REASON_MAX ? reason : null;
}
