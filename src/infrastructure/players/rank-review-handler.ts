import { z } from "zod";
import { decideRankReview, revokeRankVerification } from "@/application/players/rank-reviews";
import type { RankReviewRepository } from "@/domain/players/rank-review.repository";
import type { NotificationOutbox } from "@/domain/players/notification";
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
  getOutbox: () => NotificationOutbox;
  now: () => Date;
}

const ACCOUNT_PATH = "/account";

/** `adminEmail` sale de la sesión que ha comprobado el middleware, nunca del formulario. */
export function createRankReviewHandler({ getRepository, getOutbox, now }: RankReviewHandlerDeps) {
  return async (request: Request, adminEmail: string | undefined): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    if (!adminEmail) return jsonError("forbidden", 403);
    const parsed = requestSchema.safeParse((await readFormFields(request)) ?? {});
    if (!parsed.success) return redirectTo(`${PAGE}?error=invalid`);
    const deps = { repository: getRepository(), outbox: getOutbox(), accountPath: ACCOUNT_PATH };
    try {
      if (parsed.data.action === "revoke") {
        const result = await revokeRankVerification(deps, parsed.data, adminEmail, now());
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
