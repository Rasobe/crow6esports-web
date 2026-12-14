/** Lo que mide el motivo de una decisión. */
export const REASON_LENGTH = { min: 3, max: 200 } as const;

/** Algo que ha hecho un admin en un torneo. */
export interface Decision {
  id: number;
  createdAt: string;
  /** Null si no es de un partido concreto. */
  matchId: string | null;
  adminEmail: string;
  action: string;
  /** Con los nombres y marcadores de ese momento. */
  summary: string;
  reason: string | null;
}

export type NewDecision = Omit<Decision, "id" | "createdAt">;

/** Solo se añade: una decisión apuntada no se cambia ni se borra. */
export interface DecisionLog {
  /** Las últimas, primero la más reciente. */
  list(tournamentId: string): Promise<Decision[]>;
  add(tournamentId: string, decision: NewDecision): Promise<void>;
}
