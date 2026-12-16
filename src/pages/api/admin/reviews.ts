import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createRankReviewHandler } from "@/infrastructure/players/rank-review-handler";

const handleReview = createRankReviewHandler({
  getRepository: () => container.rankReviews,
  getOutbox: () => container.notificationOutbox,
  now: () => new Date(),
});

export const POST: APIRoute = ({ request, locals }) => handleReview(request, locals.adminEmail);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
