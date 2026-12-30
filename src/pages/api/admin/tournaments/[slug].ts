import { waitUntil } from "@vercel/functions";
import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createPrivateCode, createRoomCode } from "@/infrastructure/tournaments/random-code";
import { createTournamentActionHandler } from "@/infrastructure/tournaments/tournament-admin-handlers";

const handleAction = createTournamentActionHandler({
  getRepository: () => container.tournamentAdminRepository,
  getEvidenceFiles: () => container.evidenceFiles,
  getCalls: () => container.adminCalls,
  getDecisions: () => container.decisionLog,
  getChatModeration: () => container.chatModeration,
  getOutbox: () => container.notificationOutbox,
  getAnnouncements: () => container.announcements,
  getRosters: () => container.rosterChanges,
  createId: () => crypto.randomUUID(),
  createCode: createPrivateCode,
  createRoomCode,
  now: () => new Date(),
  getPredictor: () => container.bracketPredictor,
  confirmWaitingReplays: (before, after) =>
    container.confirmWaitingReplays(before, { ...after, entries: [...after.entries] }),
  notifyPlayers: (tournament) => container.notifyPlayers(tournament),
  runInBackground: waitUntil,
});

export const POST: APIRoute = ({ request, params, locals }) =>
  handleAction(request, params.slug, locals.adminEmail);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
