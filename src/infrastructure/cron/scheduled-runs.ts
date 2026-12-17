import { siteConfig } from "@config/site";
import { runScheduledJobs } from "@/application/admin/scheduled-jobs";
import { runMorningAutomation, runTickAutomation } from "@/application/pickem/automation";
import { remindOverdueReviews } from "@/application/players/rank-reviews";
import { purgeExpiredTournamentData } from "@/application/tournaments/data-retention";
import { runTournamentTick } from "@/application/tournaments/tournament-tick";
import { SCHEDULED_JOBS, type JobSchedule, type ScheduledJob } from "@/domain/admin/scheduled-jobs";
import { container } from "@/infrastructure/container";
import { reviewReminderMessage } from "@/infrastructure/players/rank-review-messages";
import { escalationMessage } from "@/infrastructure/tournaments/staff-messages";
import { jobAlertMessage } from "./job-messages";

const playUrl = () => `${siteConfig.url}/es/predictions/play`;

const runTournaments = async () => ({
  ...(await runTournamentTick(
    {
      repository: container.tournamentAdminRepository,
      notify: async ({ reason, ...page }) => {
        await container.staffNotifier?.publish(escalationMessage(page, reason, siteConfig.url));
      },
    },
    new Date(),
  )),
  players: await runPlayerNotices(),
});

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

const pickemDeps = () => ({
  repository: container.pickemRepository,
  log: container.automationLog,
  announcer: container.pickemAnnouncer,
  predictor: container.aiPredictor,
  playUrl: playUrl(),
});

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

const JOBS: Record<ScheduledJob, () => Promise<unknown>> = {
  tournaments: runTournaments,
  pickem: () => runTickAutomation(pickemDeps()),
  rankReviews: runRankReminders,
  retention: () =>
    purgeExpiredTournamentData(
      { retention: container.tournamentRetention, files: container.evidenceFiles },
      new Date(),
    ),
  pickemMorning: () => runMorningAutomation(pickemDeps()),
};

/**
 * Lo que lanza cada cron de vercel.json, y también el botón «Ejecutar ahora» del panel. El tick va
 * en una sola tarea porque el plan de Vercel limita las ejecuciones al mes.
 */
export function runSchedule(schedule: JobSchedule): Promise<Record<string, unknown>> {
  const jobs = Object.fromEntries(
    (Object.keys(JOBS) as ScheduledJob[])
      .filter((job) => SCHEDULED_JOBS[job].schedule === schedule)
      .map((job) => [job, JOBS[job]]),
  );
  const staff = container.staffNotifier;
  return runScheduledJobs(jobs, {
    log: container.scheduledJobLog,
    notify: staff ? (alert) => staff.publish(jobAlertMessage(alert, siteConfig.url)) : null,
    now: () => new Date(),
  });
}
