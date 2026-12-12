import { aggregateCommunity } from "@/domain/pickem/community";
import {
  buildEventRecap,
  type EventRecap,
  type RecapData,
  type RecapLocale,
} from "@/domain/pickem/event-recap";
import { GROUP_POINTS } from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { rankLeaderboard } from "@/domain/pickem/player";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { tallyHits } from "@/domain/pickem/scoring";
import { upsets } from "@/domain/pickem/stats";
import { grandFinal, playersAheadOfAi } from "@/domain/pickem/tournament-wrap";

const MAX_POINTS_PER_TEAM = GROUP_POINTS.zone + GROUP_POINTS.exactPosition;

/** Lo que sumó la IA en los grupos terminados que ordenó; null si no hubo ninguno. */
async function aiGroupPoints(stages: PickemStageRepository, eventId: string) {
  const [groups, picks] = await Promise.all([
    stages.listGroups(eventId),
    stages.listAiGroupPicks(eventId),
  ]);
  const scored = picks.filter((pick) => pick.points !== null);
  if (scored.length === 0) return null;
  const sizeOf = new Map(groups.map((group) => [group.id, group.teamIds.length]));
  return {
    points: scored.reduce((sum, pick) => sum + (pick.points ?? 0), 0),
    max: scored.reduce(
      (sum, pick) => sum + (sizeOf.get(pick.groupId) ?? 0) * MAX_POINTS_PER_TEAM,
      0,
    ),
    groups: scored.length,
  };
}

export type EventRecapResult =
  | { ok: true; recaps: Record<RecapLocale, EventRecap> }
  | { ok: false; error: "not_found" | "final_not_played" };

/**
 * Reúne los datos del evento (campeón, podio, aciertos de la IA, la gran sorpresa) y escribe el
 * borrador de la noticia en los dos idiomas.
 */
export async function getEventRecap(
  repository: PickemRepository,
  leaderboard: LeaderboardReader,
  slug: string,
  pickemUrl: (locale: RecapLocale) => string,
  now: Date = new Date(),
  stages?: PickemStageRepository,
): Promise<EventRecapResult> {
  const event = await repository.getEventBySlug(slug);
  if (!event) return { ok: false, error: "not_found" };

  const [teams, series, entries, aiPicks, userPicks, aiGroups] = await Promise.all([
    repository.listTeams(event.id),
    repository.listSeries(event.id),
    leaderboard.leaderboard(event.id),
    repository.listAiPredictions(event.id),
    repository.listEventUserPicks(event.id),
    stages ? aiGroupPoints(stages, event.id) : Promise.resolve(null),
  ]);
  const final = grandFinal(series);
  if (final?.status !== "finished" || !final.winnerId) {
    return { ok: false, error: "final_not_played" };
  }

  const name = (id: string | null) => teams.find((team) => team.id === id)?.name ?? "?";
  const championIsA = final.winnerId === final.teamAId;
  const [winnerMaps, loserMaps] = championIsA
    ? [final.scoreA, final.scoreB]
    : [final.scoreB, final.scoreA];
  const ranked = rankLeaderboard(entries);
  const ai = ranked.find((entry) => entry.isAi);
  const players = ranked.filter((entry) => !entry.isAi);
  const tally = tallyHits(aiPicks, series);
  const byId = new Map(series.map((item) => [item.id, item]));
  const exact = aiPicks.filter((pick) => {
    const played = byId.get(pick.seriesId);
    return (
      played?.status === "finished" &&
      played.winnerId === pick.winnerId &&
      played.scoreA === pick.scoreA &&
      played.scoreB === pick.scoreB
    );
  }).length;
  const finalPick = aiPicks.find((pick) => pick.seriesId === final.id);
  const topUpset = upsets(series, aggregateCommunity(series, userPicks, now))[0];

  const data: Omit<RecapData, "pickemUrl"> = {
    eventName: event.name,
    champion: name(final.winnerId),
    runnerUp: name(championIsA ? final.teamBId : final.teamAId),
    finalScore: `${winnerMaps ?? 0}-${loserMaps ?? 0}`,
    players: players.length,
    podium: players.slice(0, 3).map((entry) => ({ name: entry.displayName, points: entry.points })),
    ai: {
      points: ai?.points ?? 0,
      rank: ai?.rank ?? players.length + 1,
      hits: tally.hits,
      decided: tally.decided,
      exact,
      pickedChampion: finalPick ? name(finalPick.winnerId) : null,
    },
    aheadOfAi: playersAheadOfAi(ranked).map((entry) => entry.displayName),
    aiGroups,
    upset: topUpset
      ? { winner: name(topUpset.winnerId), loser: name(topUpset.loserId), share: topUpset.share }
      : null,
  };

  return {
    ok: true,
    recaps: {
      es: buildEventRecap({ ...data, pickemUrl: pickemUrl("es") }, "es"),
      en: buildEventRecap({ ...data, pickemUrl: pickemUrl("en") }, "en"),
    },
  };
}
