import { z } from "zod";
import { decideRankReview } from "@/application/players/rank-reviews";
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
  userId: z.uuid(),
  submittedAt: z.string().min(1).max(64),
  verdict: z.string().max(16),
  reason: z.string().max(2000).default(""),
});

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
    const parsed = decisionSchema.safeParse((await readFormFields(request)) ?? {});
    if (!parsed.success) return redirectTo(`${PAGE}?error=invalid`);
    try {
      const result = await decideRankReview(
        { repository: getRepository(), notifier: getNotifier(), message },
        parsed.data,
        adminEmail,
      );
      if (!result.ok) return redirectTo(`${PAGE}?error=${result.error}`);
      return redirectTo(`${PAGE}?done=${parsed.data.verdict}`);
    } catch (error) {
      console.error("Rank review failed", error);
      return redirectTo(`${PAGE}?error=failed`);
    }
  };
}
