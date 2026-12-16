import { siteConfig } from "@config/site";
import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { reviewDecisionMessage } from "@/infrastructure/players/rank-review-messages";
import { createRankReviewHandler } from "@/infrastructure/players/rank-review-handler";

const handleReview = createRankReviewHandler({
  getRepository: () => container.rankReviews,
  getNotifier: () => container.playerNotifier,
  message: (decision) => reviewDecisionMessage(decision, siteConfig.url),
});

export const POST: APIRoute = ({ request, locals }) => handleReview(request, locals.adminEmail);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
