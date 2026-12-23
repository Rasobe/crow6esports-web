import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createPrivateCode } from "@/infrastructure/tournaments/random-code";
import { createTournamentHandler } from "@/infrastructure/tournaments/tournament-admin-handlers";

const handleCreate = createTournamentHandler({
  getRepository: () => container.tournamentAdminRepository,
  createCode: createPrivateCode,
  now: () => new Date(),
});

export const POST: APIRoute = ({ request }) => handleCreate(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
