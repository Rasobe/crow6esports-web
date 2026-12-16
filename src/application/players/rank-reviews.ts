import type { RankReviewRepository } from "@/domain/players/rank-review.repository";
import {
  REJECTION_REASON_MAX,
  reviewsToRemind,
  type PendingReview,
  type ReviewDecision,
} from "@/domain/players/rank-review";
import type { PlayerNotifier } from "@/domain/tournaments/player-notice";

export const listPendingReviews = (repository: RankReviewRepository) => repository.listPending();

export interface DecideReviewInput {
  userId: string;
  submittedAt: string;
  verdict: string;
  reason: string;
}

export type DecideReviewResult =
  | { ok: true; notified: boolean }
  | { ok: false; error: "invalid" | "reason_required" | "stale" | "tracker_taken" };

interface DecideReviewDeps {
  repository: RankReviewRepository;
  /** Null sin webhook de Discord: la decisión se guarda igual y el jugador la ve en la web. */
  notifier: PlayerNotifier | null;
  message: (decision: ReviewDecision) => string;
}

/** El motivo limpio, o el error si falta o se pasa de largo. */
function toReason(raw: string): string | "invalid" | "reason_required" {
  const text = raw.trim();
  if (!text) return "reason_required";
  return text.length > REJECTION_REASON_MAX ? "invalid" : text;
}

function toDecision({
  verdict,
  reason,
}: DecideReviewInput): ReviewDecision | "invalid" | "reason_required" {
  if (verdict === "verified") return { verdict };
  if (verdict !== "rejected") return "invalid";
  const text = toReason(reason);
  return text === "invalid" || text === "reason_required" ? text : { verdict, reason: text };
}

/** El aviso no deshace la decisión: si Discord falla, el jugador lo ve igual en su perfil. */
async function notifyPlayer(
  { repository, notifier, message }: DecideReviewDeps,
  userId: string,
  decision: ReviewDecision,
): Promise<boolean> {
  if (!notifier) return false;
  try {
    const discordId = await repository.discordIdOf(userId);
    if (!discordId) return false;
    await notifier.publish(message(decision), [discordId]);
    return true;
  } catch (error) {
    console.error("The rank review notice failed", error);
    return false;
  }
}

/** Verifica o rechaza los peaks de un jugador y se lo dice por Discord. */
export async function decideRankReview(
  deps: DecideReviewDeps,
  input: DecideReviewInput,
  reviewer: string,
): Promise<DecideReviewResult> {
  const decision = toDecision(input);
  if (typeof decision === "string") return { ok: false, error: decision };
  const outcome = await deps.repository.decide(input.userId, input.submittedAt, decision, reviewer);
  if (outcome !== "saved") return { ok: false, error: outcome };
  return { ok: true, notified: await notifyPlayer(deps, input.userId, decision) };
}

export type RevokeReviewResult =
  { ok: true; notified: boolean } | { ok: false; error: "invalid" | "reason_required" | "stale" };

/**
 * Quita la verificación a un perfil, por ejemplo porque usaba el Tracker de otro jugador. Queda
 * rechazado con el motivo, que el jugador ve en la web, y se le avisa como en un rechazo.
 */
export async function revokeRankVerification(
  deps: DecideReviewDeps,
  publicId: string,
  rawReason: string,
  reviewer: string,
): Promise<RevokeReviewResult> {
  const reason = toReason(rawReason);
  if (reason === "invalid" || reason === "reason_required") return { ok: false, error: reason };
  const revoked = await deps.repository.revoke(publicId, reason, reviewer);
  if (!revoked) return { ok: false, error: "stale" };
  const notified = await notifyPlayer(deps, revoked.userId, { verdict: "rejected", reason });
  return { ok: true, notified };
}

interface RemindDeps {
  repository: RankReviewRepository;
  /** Null sin webhook del staff: no hay a quién recordar. */
  notify: ((overdue: readonly PendingReview[]) => Promise<void>) | null;
}

/** Recuerda al staff las revisiones atrasadas, como mucho una vez al día cada una. */
export async function remindOverdueReviews({ repository, notify }: RemindDeps, now: Date) {
  if (!notify) return { reminded: 0 };
  const pending = await repository.listPending();
  const due = new Set(reviewsToRemind(pending, now));
  const overdue = pending.filter(({ userId }) => due.has(userId));
  if (overdue.length === 0) return { reminded: 0 };
  await notify(overdue);
  await repository.markReminded([...due], now);
  return { reminded: overdue.length };
}
