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
  { ok: true; notified: boolean } | { ok: false; error: "invalid" | "reason_required" | "stale" };

interface DecideReviewDeps {
  repository: RankReviewRepository;
  /** Null sin webhook de Discord: la decisión se guarda igual y el jugador la ve en la web. */
  notifier: PlayerNotifier | null;
  message: (decision: ReviewDecision) => string;
}

function toDecision({
  verdict,
  reason,
}: DecideReviewInput): ReviewDecision | "invalid" | "reason_required" {
  if (verdict === "verified") return { verdict };
  if (verdict !== "rejected") return "invalid";
  const text = reason.trim();
  if (!text) return "reason_required";
  if (text.length > REJECTION_REASON_MAX) return "invalid";
  return { verdict, reason: text };
}

/** Verifica o rechaza los peaks de un jugador y se lo dice por Discord. */
export async function decideRankReview(
  { repository, notifier, message }: DecideReviewDeps,
  input: DecideReviewInput,
  reviewer: string,
): Promise<DecideReviewResult> {
  const decision = toDecision(input);
  if (typeof decision === "string") return { ok: false, error: decision };
  if (!(await repository.decide(input.userId, input.submittedAt, decision, reviewer))) {
    return { ok: false, error: "stale" };
  }
  if (!notifier) return { ok: true, notified: false };
  // El aviso no deshace la decisión: si Discord falla, el jugador lo ve igual en su perfil
  try {
    const discordId = await repository.discordIdOf(input.userId);
    if (!discordId) return { ok: true, notified: false };
    await notifier.publish(message(decision), [discordId]);
    return { ok: true, notified: true };
  } catch (error) {
    console.error("The rank review notice failed", error);
    return { ok: true, notified: false };
  }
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
