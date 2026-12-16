import { z } from "zod";
import { decideRankReview, revokeRankVerification } from "@/application/players/rank-reviews";
import type { RankReviewRepository } from "@/domain/players/rank-review.repository";
import type { PlayerNotifier } from "@/domain/tournaments/player-notice";
import type { ReviewDecision } from "@/domain/players/rank-review";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
  redirectTo,
} from "@/infrastructure/admin/admin-request";

const PAGE = "/admin/reviews";

const decisionSchema = z.object({
  action: z.literal("decide").default("decide"),
  userId: z.uuid(),
  submittedAt: z.string().min(1).max(64),
  verdict: z.string().max(16),
  reason: z.string().max(2000).default(""),
});

/** Quitar la verificación a otro perfil que usa el mismo Tracker. */
const revokeSchema = z.object({
  action: z.literal("revoke"),
  publicId: z.string().regex(/^[a-z0-9]{6,32}$/),
  reason: z.string().max(2000).default(""),
});

const requestSchema = z.union([revokeSchema, decisionSchema]);

interface RankReviewHandlerDeps {
  getRepository: () => RankReviewRepository;
  getNotifier: () => PlayerNotifier | null;
  message: (decision: ReviewDecision) => string;
}

/** `adminEmail` sale de la sesión que ha comprobado el middleware, nunca del formulario. */
export function createRankReviewHandler({
  getRepository,
  getNotifier,
  message,
}: RankReviewHandlerDeps) {
  return async (request: Request, adminEmail: string | undefined): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    if (!adminEmail) return jsonError("forbidden", 403);
    const parsed = requestSchema.safeParse((await readFormFields(request)) ?? {});
    if (!parsed.success) return redirectTo(`${PAGE}?error=invalid`);
    const deps = { repository: getRepository(), notifier: getNotifier(), message };
    try {
      if (parsed.data.action === "revoke") {
        const { publicId, reason } = parsed.data;
        const result = await revokeRankVerification(deps, publicId, reason, adminEmail);
        return redirectTo(result.ok ? `${PAGE}?done=revoked` : `${PAGE}?error=${result.error}`);
      }
      const result = await decideRankReview(deps, parsed.data, adminEmail);
      if (!result.ok) return redirectTo(`${PAGE}?error=${result.error}`);
      return redirectTo(`${PAGE}?done=${parsed.data.verdict}`);
    } catch (error) {
      console.error("Rank review failed", error);
      return redirectTo(`${PAGE}?error=failed`);
    }
  };
}
