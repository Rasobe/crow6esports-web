import type {
  AdminPlayerDetail,
  AdminPlayerSummary,
  PlayerProfileInput,
  PlayerSort,
  PlayerStatusFilter,
  RankInput,
} from "./player-admin";
import type { RankReviewStatus } from "./rank-review";
import type { Playlist } from "./rl-profile";

export interface PlayerSearch {
  /** Parte del nombre o el id público exacto; vacío, todos. */
  query: string;
  status: PlayerStatusFilter;
  /** Con un modo o un rango de MMR, solo quien tiene un peak que lo cumple; null, sin límite. */
  playlist: Playlist | null;
  minMmr: number | null;
  maxMmr: number | null;
  sort: PlayerSort;
  /** Desde 1. */
  page: number;
  pageSize: number;
}

/**
 * Los jugadores como los ve y cambia el staff: con la clave de servicio, sin RLS. Cada cambio
 * queda registrado con quién lo hizo (`actor`, el email del staff).
 */
export interface PlayerAdminRepository {
  search(search: PlayerSearch): Promise<{ players: AdminPlayerSummary[]; total: number }>;
  get(publicId: string): Promise<AdminPlayerDetail | null>;
  updateProfile(
    userId: string,
    profile: PlayerProfileInput,
    actor: string,
  ): Promise<"saved" | "not_found">;
  /** Con `verify`, quedan verificados por el staff. `tracker_taken`: ese Tracker ya está verificado en otro perfil. */
  updateRanks(
    userId: string,
    ranks: readonly RankInput[],
    verify: boolean,
    actor: string,
  ): Promise<"saved" | "not_found" | "tracker_taken">;
  setReview(
    userId: string,
    status: RankReviewStatus,
    reason: string | null,
    actor: string,
  ): Promise<"saved" | "no_ranks" | "tracker_taken">;
  addNote(userId: string, body: string, author: string): Promise<void>;
  /** Con `author`, solo si la escribió esa persona. False si no se ha borrado nada. */
  deleteNote(userId: string, noteId: number, author: string | null): Promise<boolean>;
  /** Pone el veto o cambia el que tiene. */
  setBan(
    userId: string,
    reason: string,
    endsAt: string | null,
    actor: string,
  ): Promise<"saved" | "not_found">;
  liftBan(userId: string, actor: string): Promise<"saved" | "not_found">;
}
