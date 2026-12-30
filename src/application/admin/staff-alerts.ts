import type { ScheduledJobLog } from "@/domain/admin/scheduled-job-log.repository";
import {
  jobHealth,
  needsAttention,
  SCHEDULED_JOB_NAMES,
  type JobHealth,
  type JobStatus,
  type ScheduledJob,
} from "@/domain/admin/scheduled-jobs";
import type { PendingReview } from "@/domain/players/rank-review";
import type { RankReviewRepository } from "@/domain/players/rank-review.repository";
import type { AdminCall, AdminCallRepository } from "@/domain/tournaments/admin-call";
import type { ChatModeration, ReportedMessage } from "@/domain/tournaments/chat-moderation";
import { RETENTION_DAYS } from "@/domain/tournaments/data-retention";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import { matchesNeedingAdmin, type MatchNeedingAdmin } from "@/domain/tournaments/match-alert";
import { isPlayable } from "@/domain/tournaments/match-check-in";
import type { ReceivedGame } from "@/domain/tournaments/received-game";
import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { TryoutRequestRepository } from "@/domain/tryouts/tryout-request.repository";

/** Tras acabar un torneo aún pueden llegar reportes del chat: se miran durante estos días. */
export const RECENTLY_FINISHED_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface TournamentAlerts {
  tournament: Tournament;
  entries: TournamentEntry[];
  matches: TournamentMatch[];
  needingAdmin: MatchNeedingAdmin[];
  calls: AdminCall[];
  chatReports: ReportedMessage[];
  /** Las repeticiones de los jugadores que no han cuadrado solas. */
  replays: ReceivedGame[];
}

export interface JobState {
  job: ScheduledJob;
  status: JobStatus | null;
  health: JobHealth;
}

export type StaffAlertSection = "tournaments" | "replays" | "reviews" | "tryouts" | "jobs";

export interface StaffAlerts {
  /** Solo los torneos con algo pendiente. */
  tournaments: TournamentAlerts[];
  reviews: PendingReview[];
  /** Null si ese rol no lo ve. */
  newTryouts: number | null;
  jobs: JobState[] | null;
  /** Lo que no se ha podido leer: el resto de la página sale igual. */
  failed: StaffAlertSection[];
}

export interface StaffAlertsDeps {
  tournaments: TournamentAdminRepository;
  calls: AdminCallRepository;
  moderation: ChatModeration;
  games: Pick<ReceivedGameRepository, "listGames">;
  reviews: RankReviewRepository;
  /** Solo para el superadmin. */
  tryouts: TryoutRequestRepository | null;
  jobs: ScheduledJobLog | null;
}

/** Los torneos en juego y los acabados en esos últimos días. */
const isWatched = (tournament: Tournament, days: number, now: Date) =>
  tournament.status === "live" ||
  (tournament.status === "finished" &&
    tournament.finishedAt !== null &&
    now.getTime() - new Date(tournament.finishedAt).getTime() <= days * DAY_MS);

/** Las que manda el PC del directo no avisan: quien lleva la mesa ya las tiene delante. */
async function pendingReplays(
  games: StaffAlertsDeps["games"],
  tournaments: readonly Tournament[],
): Promise<Map<string, ReceivedGame[]>> {
  const pending = await Promise.all(
    tournaments.map(async ({ id }) => {
      const received = await games.listGames(id, ["pending"]);
      return [id, received.filter(({ uploadedBy }) => uploadedBy !== null)] as const;
    }),
  );
  return new Map(pending);
}

async function tournamentAlerts(
  { tournaments, calls, moderation }: StaffAlertsDeps,
  tournament: Tournament,
  replays: ReceivedGame[],
  now: Date,
): Promise<TournamentAlerts> {
  const [entries, matches, reports, open, chatReports] = await Promise.all([
    tournaments.listEntries(tournament),
    tournaments.listMatches(tournament.id),
    tournaments.listReports(tournament.id),
    calls.listOpen(tournament.id),
    moderation.listReports(tournament.id),
  ]);
  const needingAdmin =
    tournament.status === "live"
      ? matchesNeedingAdmin(matches, reports, tournament.courtesyMinutes, now)
      : [];
  // Las que llegan con un resultado sin confirmar esperan al rival, no al staff
  const isWaiting = ({ onAirMatchId }: ReceivedGame) =>
    matches.some((match) => match.id === onAirMatchId && isPlayable(match));
  return {
    tournament,
    entries,
    matches,
    needingAdmin,
    calls: open,
    chatReports,
    replays: replays.filter((replay) => !isWaiting(replay)),
  };
}

const countTournament = ({ needingAdmin, calls, chatReports, replays }: TournamentAlerts) =>
  needingAdmin.length + calls.length + chatReports.length + replays.length;

/** Todo lo que espera a alguien del staff, de todos los torneos y apartados. */
export async function getStaffAlerts(deps: StaffAlertsDeps, now: Date): Promise<StaffAlerts> {
  const failed: StaffAlertSection[] = [];
  const settle = async <T>(section: StaffAlertSection, load: () => Promise<T>, empty: T) => {
    try {
      return await load();
    } catch (error) {
      console.error(`The ${section} alerts could not be loaded`, error);
      failed.push(section);
      return empty;
    }
  };
  const [tournaments, reviews, newTryouts, jobs] = await Promise.all([
    settle(
      "tournaments",
      async () => {
        const list = await deps.tournaments.list();
        // Se pueden subir repeticiones mucho después de acabar: se miran mientras se guardan
        const replays = await settle(
          "replays",
          () =>
            pendingReplays(
              deps.games,
              list.filter((item) => isWatched(item, RETENTION_DAYS, now)),
            ),
          new Map<string, ReceivedGame[]>(),
        );
        const watched = list.filter(
          (item) =>
            isWatched(item, RECENTLY_FINISHED_DAYS, now) || (replays.get(item.id)?.length ?? 0) > 0,
        );
        const all = await Promise.all(
          watched.map((item) => tournamentAlerts(deps, item, replays.get(item.id) ?? [], now)),
        );
        return all.filter((alerts) => countTournament(alerts) > 0);
      },
      [],
    ),
    settle("reviews", () => deps.reviews.listPending(), []),
    deps.tryouts
      ? settle(
          "tryouts",
          async () => (await deps.tryouts!.list({ status: "new", page: 1, pageSize: 1 })).total,
          null,
        )
      : null,
    deps.jobs
      ? settle(
          "jobs",
          async () => {
            const saved = new Map((await deps.jobs!.list()).map((status) => [status.job, status]));
            return SCHEDULED_JOB_NAMES.map((job) => {
              const status = saved.get(job) ?? null;
              return { job, status, health: jobHealth(job, status, now) };
            });
          },
          null,
        )
      : null,
  ]);
  return { tournaments, reviews, newTryouts, jobs, failed };
}

/** El número del contador del panel: cada cosa que espera a alguien cuenta una vez. */
export const countStaffAlerts = ({ tournaments, reviews, newTryouts, jobs }: StaffAlerts) =>
  tournaments.reduce((total, alerts) => total + countTournament(alerts), 0) +
  reviews.length +
  (newTryouts ?? 0) +
  (jobs ?? []).filter(({ health }) => needsAttention(health)).length;
