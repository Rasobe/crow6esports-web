import {
  formatDaySummary,
  formatMatchdayAnnouncement,
  playedToday,
  playerOfTheDay,
  teamNames,
  todaysOpenSeries,
  type PickemAnnouncer,
} from "@/domain/pickem/announcements";
import { formatGroupStageOpen, openGroupStage } from "@/domain/pickem/group-announcements";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import { isLeague } from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { rankLeaderboard } from "@/domain/pickem/player";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { championOf, formatFinalSummary } from "@/domain/pickem/tournament-wrap";

export type AnnounceResult =
  | { ok: true }
  | {
      ok: false;
      error: "nothing_to_announce" | "league_closed" | "final_not_played" | "groups_pending";
    };

/** Avisa en Discord de las series de hoy que siguen abiertas. */
export async function announceMatchday(
  repository: PickemRepository,
  announcer: PickemAnnouncer,
  event: PickemEvent,
  url: string,
  now: Date = new Date(),
): Promise<AnnounceResult> {
  const [teams, series] = await Promise.all([
    repository.listTeams(event.id),
    repository.listSeries(event.id),
  ]);
  const message = formatMatchdayAnnouncement({
    eventName: event.name,
    series: todaysOpenSeries(series, now),
    names: teamNames(teams),
    url,
  });
  if (!message) return { ok: false, error: "nothing_to_announce" };
  await announcer.publish(message, { ping: true });
  return { ok: true };
}

/** Avisa en Discord de que la liga o los grupos se pueden ordenar, hasta que se cierran. */
export async function announceGroupStage(
  stages: PickemStageRepository,
  announcer: PickemAnnouncer,
  event: PickemEvent,
  url: string,
  now: Date = new Date(),
): Promise<AnnounceResult> {
  const [list, groups] = await Promise.all([
    stages.listStages(event.id),
    stages.listGroups(event.id),
  ]);
  const stage = openGroupStage(list, groups, now);
  if (!stage) return { ok: false, error: "league_closed" };
  await announcer.publish(formatGroupStageOpen({ eventName: event.name, stage, url }), {
    ping: true,
  });
  return { ok: true };
}

/** Publica en Discord los resultados de hoy, el podio y cómo va la IA. */
export async function postDaySummary(
  repository: PickemRepository,
  leaderboard: LeaderboardReader,
  announcer: PickemAnnouncer,
  event: PickemEvent,
  url: string,
  now: Date = new Date(),
): Promise<AnnounceResult> {
  const [teams, series, entries, scored] = await Promise.all([
    repository.listTeams(event.id),
    repository.listSeries(event.id),
    leaderboard.leaderboard(event.id),
    repository.listEventScoredPicks(event.id),
  ]);
  await announcer.publish(
    formatDaySummary({
      eventName: event.name,
      playedToday: playedToday(series, now),
      names: teamNames(teams),
      leaderboard: rankLeaderboard(entries),
      dayWinner: playerOfTheDay(series, scored, now),
      url,
    }),
  );
  return { ok: true };
}

/** Cierra el torneo en Discord: campeón, podio final y quién le ganó a la IA. */
export async function postFinalSummary(
  repository: PickemRepository,
  leaderboard: LeaderboardReader,
  announcer: PickemAnnouncer,
  event: PickemEvent,
  url: string,
  /** Sin fases, el campeón solo puede salir de la gran final. */
  stages?: PickemStageRepository,
): Promise<AnnounceResult> {
  const [teams, series, entries, list, groups] = await Promise.all([
    repository.listTeams(event.id),
    repository.listSeries(event.id),
    leaderboard.leaderboard(event.id),
    stages ? stages.listStages(event.id) : [],
    stages ? stages.listGroups(event.id) : [],
  ]);
  const league = isLeague(list);
  const championId = league ? (groups[0]?.standings?.[0] ?? null) : championOf(series);
  if (!championId) return { ok: false, error: league ? "groups_pending" : "final_not_played" };
  await announcer.publish(
    formatFinalSummary({
      eventName: event.name,
      champion: teamNames(teams).get(championId) ?? null,
      leaderboard: rankLeaderboard(entries),
      url,
    }),
    { ping: true },
  );
  return { ok: true };
}
