import type { APIRoute } from "astro";
import { deleteJoinRequest, reviewJoinRequest } from "@/application/admin/join-requests";
import { container } from "@/infrastructure/container";
import { createReviewHandler } from "@/infrastructure/admin/review-handler";

const handleReview = createReviewHandler({
  review: (id, review) => reviewJoinRequest(container.joinRequestRepository, id, review),
  remove: (id) => deleteJoinRequest(container.joinRequestRepository, id),
  listPath: "/admin/join",
});

export const POST: APIRoute = ({ request, params }) => handleReview(request, params.id);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
