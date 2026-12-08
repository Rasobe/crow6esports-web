import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createPredictionHandler } from "@/infrastructure/pickem/play-handlers";

const handlePrediction = createPredictionHandler({
  getPickemRepository: () => container.pickemRepository,
  getAccountRemover: () => container.accountRemover,
});

export const POST: APIRoute = ({ request, cookies }) =>
  handlePrediction(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
