import { siteConfig } from "@config/site";
import type { APIRoute } from "astro";
import { runTournamentTick } from "@/application/tournaments/tournament-tick";
import { container } from "@/infrastructure/container";
import { createCronHandler } from "@/infrastructure/http/cron-handler";
import { escalationMessage } from "@/infrastructure/tournaments/staff-messages";

const handle = createCronHandler(
  () => container.cronSecret,
  () =>
    runTournamentTick(
      {
        repository: container.tournamentAdminRepository,
        notify: async ({ reason, ...page }) => {
          await container.staffNotifier?.publish(escalationMessage(page, reason, siteConfig.url));
        },
      },
      new Date(),
    ),
);

export const GET: APIRoute = ({ request }) => handle(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
