import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createMatchActionHandler } from "@/infrastructure/tournaments/match-handlers";

const handleAction = createMatchActionHandler({
  getTournamentDirectory: () => container.tournamentDirectory,
  getRepository: () => container.tournamentAdminRepository,
  getEvidenceFiles: () => container.evidenceFiles,
  now: () => new Date(),
});

export const POST: APIRoute = ({ request, cookies }) =>
  handleAction(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
