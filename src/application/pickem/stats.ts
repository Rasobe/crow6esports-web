import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { aggregateCommunity } from "@/domain/pickem/community";
import {
  aiStrip,
  pointsRace,
  teamTrust,
  upsets,
  type PointsRace,
  type TeamTrust,
  type Upset,
} from "@/domain/pickem/stats";
import { findPublicEvent } from "./live-bracket";

export const AI_OWNER = "IA";

export interface PickemStats {
  race: PointsRace;
  teams: TeamTrust[];
  upsets: Upset[];
  ai: { seriesId: string; hit: boolean }[];
  /** Nombres de los equipos por id. */
  teamNames: Record<string, string>;
  /** Etiqueta corta de cada serie jugada: "Falcons 3-0 Pioneers". */
  seriesLabels: Record<string, string>;
}

/**
 * Todo lo que pintan las gráficas de un evento (el destacado sin slug). Solo puntos y
 * porcentajes agregados.
 */
export async function getPickemStats(
  repository: PickemRepository,
  slug?: string,
  now: Date = new Date(),
): Promise<PickemStats | null> {
  const event = await findPublicEvent(repository, slug);
  if (!event) return null;

  const [teams, series, scored, aiPoints, communityPicks, aiPredictions] = await Promise.all([
    repository.listTeams(event.id),
    repository.listSeries(event.id),
    repository.listEventScoredPicks(event.id),
    repository.listAiPoints(event.id),
    repository.listEventUserPicks(event.id),
    repository.listAiPredictions(event.id),
  ]);
  const community = aggregateCommunity(series, communityPicks, now);
  const teamNames = Object.fromEntries(teams.map((team) => [team.id, team.name]));
  const name = (id: string | null) => (id ? (teamNames[id] ?? "?") : "?");

  const seriesLabels = Object.fromEntries(
    series
      .filter((item) => item.status === "finished")
      .map((item) => {
        const aWins = item.winnerId === item.teamAId;
        const high = Math.max(item.scoreA ?? 0, item.scoreB ?? 0);
        const low = Math.min(item.scoreA ?? 0, item.scoreB ?? 0);
        const [winner, loser] = aWins ? [item.teamAId, item.teamBId] : [item.teamBId, item.teamAId];
        return [item.id, `${name(winner)} ${high}-${low} ${name(loser)}`];
      }),
  );

  return {
    race: pointsRace(series, [
      ...scored.map((pick) => ({ owner: pick.displayName, isAi: false, ...pick })),
      ...aiPoints.map((pick) => ({ owner: AI_OWNER, isAi: true, ...pick })),
    ]),
    teams: teamTrust(series, community),
    upsets: upsets(series, community),
    ai: aiStrip(
      series,
      Object.fromEntries(aiPredictions.map((pick) => [pick.seriesId, { winnerId: pick.winnerId }])),
    ),
    teamNames,
    seriesLabels,
  };
}
