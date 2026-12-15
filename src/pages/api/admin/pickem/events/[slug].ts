import { siteConfig } from "@config/site";
import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createPickemEventActionHandler } from "@/infrastructure/pickem/pickem-admin-handlers";

const handleAction = createPickemEventActionHandler({
  getRepository: () => container.pickemRepository,
  getStageRepository: () => container.pickemStageRepository,
  createId: () => crypto.randomUUID(),
  getPredictor: () => container.aiPredictor,
  getAnnouncer: () => container.pickemAnnouncer,
  getLeaderboard: () => container.leaderboardReader,
  getTournamentSource: () => container.tournamentSource,
  playUrl: `${siteConfig.url}/es/predictions/play`,
  rankingUrl: `${siteConfig.url}/es/predictions/ranking`,
});

export const POST: APIRoute = ({ request, params }) => handleAction(request, params.slug);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
