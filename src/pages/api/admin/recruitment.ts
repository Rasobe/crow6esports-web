import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createRecruitmentHandler } from "@/infrastructure/admin/recruitment-handler";

const handleRecruitment = createRecruitmentHandler({
  getRepository: () => container.recruitmentRepository,
});

export const POST: APIRoute = ({ request }) => handleRecruitment(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
