import type { DeclaredRank } from "./rl-profile";

/**
 * La revisión a mano del enlace de RL Tracker y los peaks de un jugador. Cualquier cambio en ellos
 * la devuelve a "pending" (lo hace la base de datos); solo el staff la verifica o la rechaza.
 */
export const RANK_REVIEW_STATUSES = ["pending", "verified", "rejected"] as const;
export type RankReviewStatus = (typeof RANK_REVIEW_STATUSES)[number];

export const isRankReviewStatus = (value: unknown): value is RankReviewStatus =>
  typeof value === "string" && (RANK_REVIEW_STATUSES as readonly string[]).includes(value);

/** Lo que ve el propio jugador de su revisión. */
export interface RankReview {
  status: RankReviewStatus;
  submittedAt: string;
  /** Solo si se ha rechazado. */
  reason: string | null;
}

export const REJECTION_REASON_MAX = 300;

/** Otro perfil con el mismo Tracker: puede ser la misma persona con otra cuenta o un suplantador. */
export interface TrackerSharer {
  publicId: string;
  displayName: string;
  /** Null si nunca ha enviado sus rangos. */
  status: RankReviewStatus | null;
}

/** Una revisión pendiente, como la ve el staff. */
export interface PendingReview {
  userId: string;
  publicId: string;
  displayName: string;
  avatarUrl: string | null;
  trackerUrl: string | null;
  ranks: DeclaredRank[];
  submittedAt: string;
  remindedAt: string | null;
  /** Los demás perfiles que usan la misma cuenta de RL Tracker. */
  sharedWith: TrackerSharer[];
}

/** El perfil que ya tiene verificada esa cuenta; mientras lo esté, no se puede verificar otra vez. */
export const verifiedSharer = (review: Pick<PendingReview, "sharedWith">): TrackerSharer | null =>
  review.sharedWith.find((sharer) => sharer.status === "verified") ?? null;

export type ReviewDecision = { verdict: "verified" } | { verdict: "rejected"; reason: string };

/** Pasados estos días sin revisar, se recuerda al staff; luego, una vez al día como mucho. */
export const REVIEW_REMINDER_AFTER_DAYS = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Las revisiones atrasadas a las que toca recordar ahora. */
export function reviewsToRemind(
  pending: readonly Pick<PendingReview, "userId" | "submittedAt" | "remindedAt">[],
  now: Date,
): string[] {
  const overdueBefore = now.getTime() - REVIEW_REMINDER_AFTER_DAYS * DAY_MS;
  return pending
    .filter(
      ({ submittedAt, remindedAt }) =>
        new Date(submittedAt).getTime() <= overdueBefore &&
        (!remindedAt || new Date(remindedAt).getTime() <= now.getTime() - DAY_MS),
    )
    .map(({ userId }) => userId);
}

/** Días enteros que lleva esperando, para el panel y los recordatorios. */
export const daysWaiting = (submittedAt: string, now: Date): number =>
  Math.max(0, Math.floor((now.getTime() - new Date(submittedAt).getTime()) / DAY_MS));
