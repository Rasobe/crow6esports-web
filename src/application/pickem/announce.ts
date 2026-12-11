import {
  formatDaySummary,
  formatMatchdayAnnouncement,
  playedToday,
  playerOfTheDay,
  teamNames,
  todaysOpenSeries,
  type PickemAnnouncer,
} from "@/domain/pickem/announcements";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { rankLeaderboard } from "@/domain/pickem/player";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { championOf, formatFinalSummary } from "@/domain/pickem/tournament-wrap";

export type AnnounceResult =
  { ok: true } | { ok: false; error: "nothing_to_announce" | "final_not_played" };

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
): Promise<AnnounceResult> {
  const [teams, series, entries] = await Promise.all([
    repository.listTeams(event.id),
    repository.listSeries(event.id),
    leaderboard.leaderboard(event.id),
  ]);
  const championId = championOf(series);
  if (!championId) return { ok: false, error: "final_not_played" };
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
