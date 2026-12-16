import type { PendingReview, ReviewDecision } from "./rank-review";

/** Las revisiones de rangos, como las ve el staff: con la clave de servicio, sin RLS. */
export interface RankReviewRepository {
  /** Las pendientes, de la más antigua a la más nueva. */
  listPending(): Promise<PendingReview[]>;
  /**
   * Cierra la revisión solo si sigue pendiente y es la misma que vio el staff (mismo envío). False
   * si el jugador la ha cambiado entretanto o ya la había cerrado otro.
   */
  decide(
    userId: string,
    submittedAt: string,
    decision: ReviewDecision,
    reviewer: string,
  ): Promise<boolean>;
  markReminded(userIds: readonly string[], at: Date): Promise<void>;
  /** El usuario de Discord con el que entra, para avisarle; null si no se encuentra. */
  discordIdOf(userId: string): Promise<string | null>;
}
