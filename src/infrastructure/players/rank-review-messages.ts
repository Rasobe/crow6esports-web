import { daysWaiting, type PendingReview, type ReviewDecision } from "@/domain/players/rank-review";
import { escapeMarkdown } from "@/infrastructure/tournaments/staff-messages";

const REVIEWS_PAGE = "/admin/reviews";
const EDIT_PAGE = "/es/players/me";
/** Los que caben en un mensaje de Discord sin pasarse de largo. */
const MAX_LISTED = 10;

/** Al staff, cuando un jugador manda o cambia sus peaks. */
export const reviewSubmittedMessage = (displayName: string, siteUrl: string) =>
  `🔎 **${escapeMarkdown(displayName)}** ha enviado sus rangos para verificar. Revísalos en ${siteUrl}${REVIEWS_PAGE}`;

/** Al jugador, con una mención. El motivo del rechazo solo se ve en la web. */
export const reviewDecisionMessage = (decision: ReviewDecision, siteUrl: string) =>
  decision.verdict === "verified"
    ? "✅ Tus rangos están verificados: ya puedes inscribirte en los torneos de Crow 6."
    : `❌ No hemos podido verificar tus rangos. Mira el motivo y corrígelos en ${siteUrl}${EDIT_PAGE}`;

/** Al staff, con las revisiones que llevan días esperando. */
export function reviewReminderMessage(
  overdue: readonly PendingReview[],
  now: Date,
  siteUrl: string,
): string {
  const lines = overdue
    .slice(0, MAX_LISTED)
    .map(
      ({ displayName, submittedAt }) =>
        `• ${escapeMarkdown(displayName)}: ${daysWaiting(submittedAt, now)} días esperando`,
    );
  const rest = overdue.length - lines.length;
  if (rest > 0) lines.push(`• y ${rest} más`);
  return [
    `⏰ Hay ${overdue.length === 1 ? "1 verificación de rangos" : `${overdue.length} verificaciones de rangos`} sin revisar:`,
    ...lines,
    `${siteUrl}${REVIEWS_PAGE}`,
  ].join("\n");
}
