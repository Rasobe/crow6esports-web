import type { APIRoute } from "astro";
import { siteConfig } from "@config/site";
import { publicAnnouncementMessage } from "@/infrastructure/announcements/public-messages";
import { container } from "@/infrastructure/container";
import { createBroadcastActionHandler } from "@/infrastructure/tournaments/broadcast-handlers";

const handleAction = createBroadcastActionHandler({
  getRepository: () => container.tournamentAdminRepository,
  getBroadcasts: () => container.broadcasts,
  getAnnouncements: () => ({
    log: container.announcementLog,
    announcer: container.publicAnnouncer,
    message: (announcement) => publicAnnouncementMessage(announcement, siteConfig.url),
  }),
});

export const POST: APIRoute = ({ request, params, locals }) =>
  handleAction(request, params.slug, locals.adminEmail);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
