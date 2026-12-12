import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createGroupPredictionHandler } from "@/infrastructure/pickem/play-handlers";

const handleGroupPrediction = createGroupPredictionHandler({
  getStageRepository: () => container.pickemStageRepository,
});

export const POST: APIRoute = ({ request, cookies }) =>
  handleGroupPrediction(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
