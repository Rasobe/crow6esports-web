import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createPrivateCode } from "@/infrastructure/tournaments/private-code";
import { createTournamentHandler } from "@/infrastructure/tournaments/tournament-admin-handlers";

const handleCreate = createTournamentHandler({
  getRepository: () => container.tournamentAdminRepository,
  createId: () => crypto.randomUUID(),
  createCode: createPrivateCode,
  now: () => new Date(),
});

export const POST: APIRoute = ({ request }) => handleCreate(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
