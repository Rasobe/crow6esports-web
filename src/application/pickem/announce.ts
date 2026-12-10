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

export type AnnounceResult = { ok: true } | { ok: false; error: "nothing_to_announce" };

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
  await announcer.publish(message);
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
