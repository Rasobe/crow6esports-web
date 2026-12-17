import { MMR_CUTOFFS } from "@config/rl-ranks";
import type { APIRoute } from "astro";
import { getMmrCutoffs } from "@/application/players/mmr-cutoffs";
import { container } from "@/infrastructure/container";
import { createPlayerAdminHandler } from "@/infrastructure/players/player-admin-handler";

const handlePlayers = createPlayerAdminHandler({
  getRepository: () => container.playerAdmin,
  getOutbox: () => container.notificationOutbox,
  getRemover: () => container.accountRemover,
  getCutoffs: async () => (await getMmrCutoffs(container.mmrCutoffs, MMR_CUTOFFS)).cutoffs,
  now: () => new Date(),
});

export const POST: APIRoute = ({ request, locals }) =>
  handlePlayers(request, { email: locals.adminEmail, role: locals.adminRole });

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
