import type {
  AdminPlayerDetail,
  AdminPlayerSummary,
  PlayerProfileInput,
  PlayerStatusFilter,
  RankInput,
} from "./player-admin";
import type { RankReviewStatus } from "./rank-review";

export interface PlayerSearch {
  /** Parte del nombre o el id público exacto; vacío, todos. */
  query: string;
  status: PlayerStatusFilter;
  /** Desde 1. */
  page: number;
  pageSize: number;
}

/**
 * Los jugadores como los ve y cambia el staff: con la clave de servicio, sin RLS. Cada cambio
 * queda registrado con quién lo hizo (`actor`, el email del staff).
 */
export interface PlayerAdminRepository {
  /** Los más nuevos primero. */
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
}
