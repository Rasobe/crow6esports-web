import type { APIRoute } from "astro";
import { logoFileName } from "@/domain/pickem/team-logo";
import { container } from "@/infrastructure/container";
import { createTournamentLogoUploadHandler } from "@/infrastructure/tournaments/tournament-logo-handlers";

const handleUpload = createTournamentLogoUploadHandler({
  getRepository: () => container.tournamentAdminRepository,
  getStore: () => container.tournamentLogoStore,
  // Un id al azar: con el del torneo se podría adivinar la marca antes de anunciarla
  createFileName: () => logoFileName(crypto.randomUUID(), Date.now()),
});

export const POST: APIRoute = ({ request, params }) => handleUpload(request, params.slug);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
