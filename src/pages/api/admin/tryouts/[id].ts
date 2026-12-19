import type { APIRoute } from "astro";
import { reviewTryoutRequest } from "@/application/admin/tryout-requests";
import { container } from "@/infrastructure/container";
import { createReviewHandler } from "@/infrastructure/admin/review-handler";

const handleReview = createReviewHandler({
  review: (id, review) => reviewTryoutRequest(container.tryoutRequestRepository, id, review),
});

export const POST: APIRoute = ({ request, params }) => handleReview(request, params.id);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
