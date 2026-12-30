import { ROUTES } from "@config/routes";
import { siteConfig } from "@config/site";
import { runScheduledJobs } from "@/application/admin/scheduled-jobs";
import { announcePublicNews } from "@/application/announcements/announce-public";
import { runMorningAutomation, runTickAutomation } from "@/application/pickem/automation";
import { awardBadges } from "@/application/players/award-badges";
import { remindOverdueReviews } from "@/application/players/rank-reviews";
import { notifySearchEngines } from "@/application/site/notify-search-engines";
import { purgeExpiredTournamentData } from "@/application/tournaments/data-retention";
import { runTournamentTick } from "@/application/tournaments/tournament-tick";
import { sendTournamentReminders } from "@/application/tournaments/tournament-reminders";
import {
  fallbackOf,
  needsFallback,
  SCHEDULED_JOBS,
  type JobSchedule,
  type ScheduledJob,
} from "@/domain/admin/scheduled-jobs";
import { applicationCutoff } from "@/domain/tryouts/application-retention";
import { publicAnnouncementMessage } from "@/infrastructure/announcements/public-messages";
import { container } from "@/infrastructure/container";
import { loadPublicPages } from "@/infrastructure/site/public-pages";
import { reviewReminderMessage } from "@/infrastructure/players/rank-review-messages";
import { escalationMessage } from "@/infrastructure/tournaments/staff-messages";
import { jobAlertMessage } from "./job-messages";

const playUrl = () => `${siteConfig.url}/es/predictions/play`;

const forecastDeps = () => {
  const forecaster = container.seriesForecaster;
  return forecaster ? { forecaster, forecasts: container.seriesForecasts } : undefined;
};

const runTournaments = async () => ({
  ...(await runTournamentTick(
    {
      repository: container.tournamentAdminRepository,
      ledger: container.escalationLedger,
      notify: async ({ reason, ...page }) => {
        await container.staffNotifier?.publish(escalationMessage(page, reason, siteConfig.url));
      },
      forecasts: forecastDeps(),
      onSettled: container.confirmWaitingReplays,
    },
    new Date(),
  )),
  players: await runPlayerNotices(),
  reminders: await runReminders(),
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

/** Sin RESEND_API_KEY no hay correo: se salta sin leer nada. */
const runReminders = async () => {
  const mailer = container.reminderMailer;
  if (!mailer) return { skipped: "no_mailer" };
  const now = new Date();
  const open = (await container.tournamentAdminRepository.list()).filter(
    ({ status }) => status === "registration" || status === "check_in" || status === "live",
  );
  const deps = {
    repository: container.tournamentAdminRepository,
    log: container.reminderLog,
    mailer,
  };
  const total = { sent: 0, failed: 0 };
  for (const tournament of open) {
    try {
      const outcome = await sendTournamentReminders(deps, tournament, now);
      total.sent += outcome.sent;
      total.failed += outcome.failed;
    } catch (error) {
      console.error(`The email reminders of ${tournament.slug} failed`, error);
    }
  }
  if (total.failed > 0) console.error(`${total.failed} tournament reminder emails failed`);
  return total;
};

const pickemDeps = () => ({
  repository: container.pickemRepository,
  stages: container.pickemStageRepository,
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

/** Bing y los demás buscadores de IndexNow; Google no lo usa y sigue con el sitemap. */
const runIndexing = async () => {
  const indexer = container.searchIndexer;
  if (!indexer) return { skipped: "not_production" };
  const groups = await loadPublicPages(["es", "en"]);
  const pages = groups.flatMap(({ versions }) =>
    versions.map(({ locale, path, lastmod }) => ({
      url: `${siteConfig.url}/${locale}${path === ROUTES.home ? "" : path}`,
      lastmod,
    })),
  );
  return notifySearchEngines({ log: container.indexingLog, indexer }, pages);
};

/** Lo que la política de privacidad promete borrar: datos de torneos acabados y solicitudes. */
const runRetention = async () => {
  const now = new Date();
  return {
    ...(await purgeExpiredTournamentData(
      { retention: container.tournamentRetention, files: container.evidenceFiles },
      now,
    )),
    applications: await container.applicationRetention.deleteSentBefore(applicationCutoff(now)),
  };
};

const JOBS: Record<ScheduledJob, () => Promise<unknown>> = {
  tournaments: runTournaments,
  pickem: () => runTickAutomation(pickemDeps()),
  rankReviews: runRankReminders,
  retention: runRetention,
  pickemMorning: () => runMorningAutomation(pickemDeps()),
  indexing: runIndexing,
  badges: () =>
    awardBadges(
      {
        tournaments: container.tournamentDirectory,
        games: container.receivedGames,
        ledger: container.badgeLedger,
      },
      new Date(),
    ),
  announcements: () => {
    const announcer = container.publicAnnouncer;
    return announcer
      ? announcePublicNews(
          {
            tournaments: container.tournamentDirectory,
            articles: container.articleRepository,
            log: container.announcementLog,
            announcer,
            message: (announcement) => publicAnnouncementMessage(announcement, siteConfig.url),
          },
          new Date(),
        )
      : Promise.resolve({ skipped: "no_webhook" });
  },
};

const isOwnJob = (schedule: JobSchedule) => (job: ScheduledJob) =>
  SCHEDULED_JOBS[job].schedule === schedule;

/** Las tareas de otro turno que este relanza porque el suyo no llega. */
async function fallbackJobs(schedule: JobSchedule): Promise<ScheduledJob[]> {
  const candidates = (Object.keys(JOBS) as ScheduledJob[]).filter(
    (job) => fallbackOf(job) === schedule,
  );
  const now = new Date();
  const due = await Promise.all(
    candidates.map(async (job) => {
      try {
        return needsFallback(job, await container.scheduledJobLog.find(job), now);
      } catch (error) {
        // Sin registro no se sabe si su turno llega: mejor ejecutarla de más que dejarla parada
        console.error(`The status of the ${job} job could not be read`, error);
        return true;
      }
    }),
  );
  return candidates.filter((_, index) => due[index]);
}

/**
 * Lo que lanza cada cron (vercel.json y pg_cron), y también el botón «Ejecutar ahora» del panel.
 * El tick va en una sola tarea porque el plan de Vercel limita las ejecuciones al mes.
 */
export async function runSchedule(schedule: JobSchedule): Promise<Record<string, unknown>> {
  const names = [
    ...(Object.keys(JOBS) as ScheduledJob[]).filter(isOwnJob(schedule)),
    ...(await fallbackJobs(schedule)),
  ];
  const jobs = Object.fromEntries(names.map((job) => [job, JOBS[job]]));
  const staff = container.staffNotifier;
  return runScheduledJobs(jobs, {
    log: container.scheduledJobLog,
    notify: staff ? (alert) => staff.publish(jobAlertMessage(alert, siteConfig.url)) : null,
    now: () => new Date(),
  });
}
