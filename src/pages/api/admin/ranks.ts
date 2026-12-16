import { MMR_CUTOFFS } from "@config/rl-ranks";
import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createMmrCutoffsHandler } from "@/infrastructure/players/mmr-cutoffs-handler";

const handleCutoffs = createMmrCutoffsHandler({
  getRepository: () => container.mmrCutoffs,
  fallback: MMR_CUTOFFS,
});

export const POST: APIRoute = ({ request, locals }) => handleCutoffs(request, locals.adminEmail);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
