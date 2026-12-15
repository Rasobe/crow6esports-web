import { siteConfig } from "@config/site";
import type { APIRoute } from "astro";
import { runTickAutomation } from "@/application/pickem/automation";
import { runTournamentTick } from "@/application/tournaments/tournament-tick";
import { container } from "@/infrastructure/container";
import { createCronHandler, runJobs } from "@/infrastructure/http/cron-handler";
import { escalationMessage } from "@/infrastructure/tournaments/staff-messages";

const runPickem = () =>
  runTickAutomation({
    repository: container.pickemRepository,
    log: container.automationLog,
    announcer: container.pickemAnnouncer,
    predictor: container.aiPredictor,
    playUrl: `${siteConfig.url}/es/predictions/play`,
  });

const runTournaments = () =>
  runTournamentTick(
    {
      repository: container.tournamentAdminRepository,
      notify: async ({ reason, ...page }) => {
        await container.staffNotifier?.publish(escalationMessage(page, reason, siteConfig.url));
      },
    },
    new Date(),
  );

// Una sola tarea para los dos: el plan de Vercel limita las ejecuciones al mes
const handle = createCronHandler(
  () => container.cronSecret,
  () => runJobs({ tournaments: runTournaments, pickem: runPickem }),
);

export const GET: APIRoute = ({ request }) => handle(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
