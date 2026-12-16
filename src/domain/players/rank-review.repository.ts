import type { PendingReview, ReviewDecision } from "./rank-review";

/**
 * - `stale`: el jugador la ha cambiado entretanto o ya la había cerrado otro.
 * - `tracker_taken`: esa cuenta de RL Tracker ya está verificada en otro perfil.
 */
export type ReviewOutcome = "saved" | "stale" | "tracker_taken";

/** Las revisiones de rangos, como las ve el staff: con la clave de servicio, sin RLS. */
export interface RankReviewRepository {
  /** Las pendientes, de la más antigua a la más nueva. */
  listPending(): Promise<PendingReview[]>;
  /** Cierra la revisión solo si sigue pendiente y es la misma que vio el staff (mismo envío). */
  decide(
    userId: string,
    submittedAt: string,
    decision: ReviewDecision,
    reviewer: string,
  ): Promise<ReviewOutcome>;
  /**
   * Quita la verificación de un perfil (la deja rechazada con el motivo), por ejemplo si usaba el
   * Tracker de otro. Null si ya no estaba verificado.
   */
  revoke(publicId: string, reason: string, reviewer: string): Promise<{ userId: string } | null>;
  markReminded(userIds: readonly string[], at: Date): Promise<void>;
  /** El usuario de Discord con el que entra, para avisarle; null si no se encuentra. */
  discordIdOf(userId: string): Promise<string | null>;
}
