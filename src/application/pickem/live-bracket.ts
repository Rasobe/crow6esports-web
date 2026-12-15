import type { AiPrediction } from "@/domain/pickem/ai-prediction";
import { bracketReadiness, type BracketReadiness } from "@/domain/pickem/bracket-readiness";
import { projectBracket, type ProjectedSlots } from "@/domain/pickem/bracket-projection";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import {
  BRACKET_SIDES,
  swissSeries,
  type PickemSeries,
  type SeriesSide,
} from "@/domain/pickem/pickem-series";
import type { SwissRules } from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import {
  swissPoolRecords,
  swissStandings,
  type SwissPoolRecord,
  type SwissRecord,
} from "@/domain/brackets/swiss";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import {
  aggregateCommunity,
  communityShare,
  type CommunitySeries,
} from "@/domain/pickem/community";
import { tallyHits, type SeriesPick } from "@/domain/pickem/scoring";
import { teamProfile, type TeamProfile } from "@/domain/pickem/team-profile";

export type LiveTeam = Pick<PickemTeam, "id" | "name" | "logoUrl" | "region" | "seed"> &
  TeamProfile;

export interface LiveSeries extends Pick<
  PickemSeries,
  "id" | "side" | "round" | "bestOf" | "startsAt" | "status" | "scoreA" | "scoreB" | "winnerId"
> {
  slots: ProjectedSlots;
  ai: Omit<AiPrediction, "seriesId"> | null;
  /** Si la IA acertó el ganador; null mientras no se ha jugado o sin predicción. */
  aiHit: boolean | null;
  /** Equipo más votado por la comunidad, solo con la serie ya cerrada. */
  community: { teamId: string; share: number; total: number } | null;
  /** Solo en el suizo: el balance con el que llegan los equipos a la serie. */
  record: SwissPoolRecord | null;
}

export interface LiveRound {
  round: number;
  /** Última ronda de su lado: "final del upper", "final del lower" o la gran final. */
  isLast: boolean;
  series: LiveSeries[];
}

export interface LiveSide {
  side: SeriesSide;
  rounds: LiveRound[];
}

export interface AiScore {
  hits: number;
  decided: number;
  /** Marcadores exactos entre los aciertos. */
  exact: number;
  /** Series con predicción, jugadas o no. */
  predicted: number;
}

export interface LiveSwiss {
  rules: SwissRules;
  standings: Pick<SwissRecord, "teamId" | "wins" | "losses" | "gameDiff" | "status">[];
}

export interface LiveBracket {
  event: Pick<PickemEvent, "slug" | "name" | "status" | "startsOn" | "endsOn" | "format">;
  teams: Record<string, LiveTeam>;
  /** El suizo va primero: se juega antes que el cuadro. */
  sides: LiveSide[];
  /** Tabla de balances; null si el evento no tiene fase suiza. */
  swiss: LiveSwiss | null;
  ai: AiScore | null;
}

const STATUS_PRIORITY: Record<PickemEvent["status"], number> = {
  live: 0,
  open: 1,
  finished: 2,
  draft: 3,
};

/** El evento que enseña la página: el que está en juego, si no el abierto, si no el último. */
export function pickFeaturedEvent(events: readonly PickemEvent[]): PickemEvent | null {
  const visible = events.filter((event) => event.status !== "draft");
  return (
    [...visible].sort(
      (a, b) =>
        STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status] ||
        b.startsOn.localeCompare(a.startsOn),
    )[0] ?? null
  );
}

function aiScore(series: readonly PickemSeries[], picks: readonly AiPrediction[]): AiScore | null {
  if (picks.length === 0) return null;
  const byId = new Map(series.map((item) => [item.id, item]));
  const exact = picks.filter((pick) => {
    const played = byId.get(pick.seriesId);
    return (
      played?.status === "finished" &&
      played.winnerId === pick.winnerId &&
      played.scoreA === pick.scoreA &&
      played.scoreB === pick.scoreB
    );
  }).length;
  return { ...tallyHits(picks, series), exact, predicted: picks.length };
}

function favourite(item: PickemSeries, votes: CommunitySeries | undefined) {
  if (!votes || !item.teamAId || !item.teamBId) return null;
  const teamId =
    communityShare(votes, item.teamAId) >= communityShare(votes, item.teamBId)
      ? item.teamAId
      : item.teamBId;
  return { teamId, share: communityShare(votes, teamId), total: votes.total };
}

function toLiveSeries(
  item: PickemSeries,
  slots: ProjectedSlots,
  pick: AiPrediction | undefined,
  votes: CommunitySeries | undefined,
  record: SwissPoolRecord | null,
): LiveSeries {
  const ai = pick
    ? {
        winnerId: pick.winnerId,
        scoreA: pick.scoreA,
        scoreB: pick.scoreB,
        confidence: pick.confidence,
        reason: pick.reason,
      }
    : null;
  return {
    id: item.id,
    side: item.side,
    round: item.round,
    bestOf: item.bestOf,
    startsAt: item.startsAt,
    status: item.status,
    scoreA: item.scoreA,
    scoreB: item.scoreB,
    winnerId: item.winnerId,
    slots,
    ai,
    aiHit: ai && item.status === "finished" ? ai.winnerId === item.winnerId : null,
    community: favourite(item, votes),
    record,
  };
}

export function buildLiveBracket(
  event: PickemEvent,
  teams: readonly PickemTeam[],
  series: readonly PickemSeries[],
  picks: readonly AiPrediction[],
  communityPicks: readonly SeriesPick[] = [],
  now: Date = new Date(),
  swissRules: SwissRules | null = null,
): LiveBracket {
  const projected = projectBracket(series, picks);
  const community = aggregateCommunity(series, communityPicks, now);
  const pickBySeries = new Map(picks.map((pick) => [pick.seriesId, pick]));

  const records = swissPoolRecords(swissSeries(series));

  const sides = (["swiss", ...BRACKET_SIDES] as const)
    .map((side) => {
      const ofSide = series.filter((item) => item.side === side);
      const rounds = [...new Set(ofSide.map((item) => item.round))].sort((a, b) => a - b);
      return {
        side,
        rounds: rounds.map((round) => ({
          round,
          isLast: round === rounds.at(-1),
          series: ofSide
            .filter((item) => item.round === round)
            .sort((a, b) => a.position - b.position)
            .map((item) =>
              toLiveSeries(
                item,
                projected.get(item.id)!,
                pickBySeries.get(item.id),
                community[item.id],
                records.get(item.id) ?? null,
              ),
            ),
        })),
      };
    })
    .filter((side) => side.rounds.length > 0);

  return {
    event: {
      slug: event.slug,
      name: event.name,
      status: event.status,
      startsOn: event.startsOn,
      endsOn: event.endsOn,
      format: event.format,
    },
    teams: Object.fromEntries(
      teams.map((team) => [
        team.id,
        {
          id: team.id,
          name: team.name,
          logoUrl: team.logoUrl,
          region: team.region,
          seed: team.seed,
          ...teamProfile(team),
        },
      ]),
    ),
    sides,
    swiss: swissRules ? liveSwiss(teams, series, swissRules) : null,
    ai: aiScore(series, picks),
  };
}

function liveSwiss(
  teams: readonly PickemTeam[],
  series: readonly PickemSeries[],
  rules: SwissRules,
): LiveSwiss {
  return {
    rules,
    standings: swissStandings(teams, swissSeries(series), rules).map(
      ({ teamId, wins, losses, gameDiff, status }) => ({ teamId, wins, losses, gameDiff, status }),
    ),
  };
}

const swissRulesOf = async (stages: PickemStageRepository | undefined, eventId: string) =>
  stages
    ? ((await stages.listStages(eventId)).find((stage) => stage.kind === "swiss")?.swiss ?? null)
    : null;

async function loadBracket(
  repository: PickemRepository,
  event: PickemEvent,
  stages: PickemStageRepository | undefined,
) {
  const [teams, series, picks, communityPicks, swissRules] = await Promise.all([
    repository.listTeams(event.id),
    repository.listSeries(event.id),
    repository.listAiPredictions(event.id),
    repository.listEventUserPicks(event.id),
    swissRulesOf(stages, event.id),
  ]);
  return {
    bracket: buildLiveBracket(event, teams, series, picks, communityPicks, new Date(), swissRules),
    readiness: bracketReadiness(series, picks),
  };
}

/** Un evento público por su slug, o el destacado sin slug. Los borradores no existen. */
export async function findPublicEvent(
  repository: PickemRepository,
  slug?: string,
): Promise<PickemEvent | null> {
  const event = slug
    ? await repository.getEventBySlug(slug)
    : pickFeaturedEvent(await repository.listEvents());
  return event && event.status !== "draft" ? event : null;
}

/** El cuadro público de un evento (o del destacado si no se indica ninguno). */
export async function getLiveBracket(
  repository: PickemRepository,
  slug?: string,
  /** Sin fases, el suizo no tiene tabla de balances (el resto se ve igual). */
  stages?: PickemStageRepository,
): Promise<LiveBracket | null> {
  const event = await findPublicEvent(repository, slug);
  if (!event) return null;
  return (await loadBracket(repository, event, stages)).bracket;
}

/** El mismo cuadro para el admin, también en borrador: así se revisa antes de abrirlo. */
export async function getAdminBracket(
  repository: PickemRepository,
  slug: string,
  stages?: PickemStageRepository,
): Promise<{ bracket: LiveBracket; readiness: BracketReadiness } | null> {
  const event = await repository.getEventBySlug(slug);
  return event ? loadBracket(repository, event, stages) : null;
}
