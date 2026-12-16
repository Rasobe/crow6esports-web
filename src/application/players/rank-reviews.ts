import type { RankReviewRepository } from "@/domain/players/rank-review.repository";
import {
  REJECTION_REASON_MAX,
  reviewsToRemind,
  type PendingReview,
  type ReviewDecision,
} from "@/domain/players/rank-review";
import type { NotificationOutbox } from "@/domain/players/notification";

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
  outbox: NotificationOutbox;
  /** Ruta sin idioma de la cuenta, donde ve el motivo y corrige sus rangos. */
  accountPath: string;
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

/**
 * El aviso no deshace la decisión: si falla, el jugador la ve igual en su cuenta. El motivo del
 * rechazo no va en el aviso, solo en la cuenta. `key` evita avisar dos veces de lo mismo.
 */
async function notifyPlayer(
  { outbox, accountPath }: DecideReviewDeps,
  userId: string,
  decision: ReviewDecision,
  key: string,
): Promise<boolean> {
  try {
    await outbox.notifyUser(userId, {
      key,
      kind: decision.verdict === "verified" ? "rank_verified" : "rank_rejected",
      data: {},
      linkPath: accountPath,
    });
    return true;
  } catch (error) {
    console.error("The rank review notice failed", error);
    return false;
  }
}

/** Verifica o rechaza los peaks de un jugador y se lo dice en la campana. */
export async function decideRankReview(
  deps: DecideReviewDeps,
  input: DecideReviewInput,
  reviewer: string,
): Promise<DecideReviewResult> {
  const decision = toDecision(input);
  if (typeof decision === "string") return { ok: false, error: decision };
  const outcome = await deps.repository.decide(input.userId, input.submittedAt, decision, reviewer);
  if (outcome !== "saved") return { ok: false, error: outcome };
  const key = `rank:${input.submittedAt}`;
  return { ok: true, notified: await notifyPlayer(deps, input.userId, decision, key) };
}

export type RevokeReviewResult =
  { ok: true; notified: boolean } | { ok: false; error: "invalid" | "reason_required" | "stale" };

/**
 * Quita la verificación a un perfil, por ejemplo porque usaba el Tracker de otro jugador. Queda
 * rechazado con el motivo, que el jugador ve en la web, y se le avisa como en un rechazo.
 */
export async function revokeRankVerification(
  deps: DecideReviewDeps,
  { publicId, reason: rawReason }: { publicId: string; reason: string },
  reviewer: string,
  now: Date,
): Promise<RevokeReviewResult> {
  const reason = toReason(rawReason);
  if (reason === "invalid" || reason === "reason_required") return { ok: false, error: reason };
  const revoked = await deps.repository.revoke(publicId, reason, reviewer);
  if (!revoked) return { ok: false, error: "stale" };
  const notified = await notifyPlayer(
    deps,
    revoked.userId,
    { verdict: "rejected", reason },
    `rank_revoked:${now.toISOString()}`,
  );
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
