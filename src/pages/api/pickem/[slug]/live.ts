import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createLiveBracketHandler } from "@/infrastructure/pickem/live-bracket-handler";

const handleLive = createLiveBracketHandler({
  getRepository: () => container.pickemRepository,
  getStageRepository: () => container.pickemStageRepository,
});

export const GET: APIRoute = ({ params }) => handleLive(params.slug);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
