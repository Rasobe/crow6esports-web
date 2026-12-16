import { siteConfig } from "@config/site";
import type { APIRoute } from "astro";
import { runTickAutomation } from "@/application/pickem/automation";
import { remindOverdueReviews } from "@/application/players/rank-reviews";
import { purgeExpiredTournamentData } from "@/application/tournaments/data-retention";
import { runTournamentTick } from "@/application/tournaments/tournament-tick";
import { container } from "@/infrastructure/container";
import { createCronHandler, runJobs } from "@/infrastructure/http/cron-handler";
import { reviewReminderMessage } from "@/infrastructure/players/rank-review-messages";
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

/**
 * Después de cerrar plazos: así también se avisa de los partidos que acaban de tener rival. La base
 * de datos no repite a nadie un aviso que ya tiene de alguna acción anterior.
 */
const runPlayerNotices = async () => {
  const now = new Date();
  const open = (await container.tournamentAdminRepository.list()).filter(
    ({ status }) => status === "check_in" || status === "live",
  );
  let due = 0;
  for (const tournament of open) {
    try {
      due += await container.notifyPlayers(tournament, now);
    } catch (error) {
      console.error(`The player notices of ${tournament.slug} failed`, error);
    }
  }
  return { due };
};

const runDataRetention = () =>
  purgeExpiredTournamentData(
    { retention: container.tournamentRetention, files: container.evidenceFiles },
    new Date(),
  );

const runRankReminders = () => {
  const staff = container.staffNotifier;
  const now = new Date();
  return remindOverdueReviews(
    {
      repository: container.rankReviews,
      notify: staff
        ? (overdue) => staff.publish(reviewReminderMessage(overdue, now, siteConfig.url))
        : null,
    },
    now,
  );
};

// Una sola tarea para todo: el plan de Vercel limita las ejecuciones al mes
const handle = createCronHandler(
  () => container.cronSecret,
  () =>
    runJobs({
      tournaments: async () => ({
        ...(await runTournaments()),
        players: await runPlayerNotices(),
      }),
      pickem: runPickem,
      rankReviews: runRankReminders,
      retention: runDataRetention,
    }),
);

export const GET: APIRoute = ({ request }) => handle(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
