import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { rankLeaderboard, type RankedEntry } from "@/domain/pickem/player";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { championOf } from "@/domain/pickem/tournament-wrap";
import { findPublicEvent, getLiveBracket, type LiveBracket } from "./live-bracket";
import { getLiveGroupStage, type PlayGroupStage } from "./play-groups";
import { getPickemStats, type PickemStats } from "./stats";

export interface PredictionEventCard extends Pick<
  PickemEvent,
  "slug" | "name" | "startsOn" | "endsOn" | "status" | "season"
> {
  teams: number;
  /** Solo en los terminados con la gran final jugada. */
  champion: Pick<PickemTeam, "name" | "logoUrl"> | null;
}

export interface PredictionEvents {
  /** En directo: el torneo está en marcha. */
  live: PredictionEventCard[];
  /** Con las predicciones abiertas, todavía sin empezar o a punto. */
  open: PredictionEventCard[];
  finished: PredictionEventCard[];
}

/**
 * Reparte los eventos públicos por estado. Los que se juegan antes van primero en directo y
 * abiertos; los terminados, del más reciente al más antiguo. Los borradores no existen para
 * el público.
 */
export function groupPredictionEvents<
  T extends Pick<PickemEvent, "status" | "startsOn" | "endsOn">,
>(events: readonly T[]): { live: T[]; open: T[]; finished: T[] } {
  const byStart = (a: T, b: T) => a.startsOn.localeCompare(b.startsOn);
  const of = (status: PickemEvent["status"]) => events.filter((event) => event.status === status);
  return {
    live: of("live").sort(byStart),
    open: of("open").sort(byStart),
    finished: of("finished").sort(
      (a, b) => b.endsOn.localeCompare(a.endsOn) || b.startsOn.localeCompare(a.startsOn),
    ),
  };
}

/** Todos los eventos de predicciones del público, con su número de equipos y su campeón. */
export async function listPredictionEvents(
  repository: PickemRepository,
): Promise<PredictionEvents> {
  const events = (await repository.listEvents()).filter((event) => event.status !== "draft");
  const cards = await Promise.all(
    events.map(async (event): Promise<PredictionEventCard> => {
      const [teams, series] = await Promise.all([
        repository.listTeams(event.id),
        event.status === "finished" ? repository.listSeries(event.id) : Promise.resolve([]),
      ]);
      const championId = championOf(series);
      const champion = teams.find((team) => team.id === championId);
      return {
        slug: event.slug,
        name: event.name,
        startsOn: event.startsOn,
        endsOn: event.endsOn,
        status: event.status,
        season: event.season,
        teams: teams.length,
        champion: champion ? { name: champion.name, logoUrl: champion.logoUrl } : null,
      };
    }),
  );
  return groupPredictionEvents(cards);
}

export interface PredictionEventPage {
  event: PickemEvent;
  bracket: LiveBracket | null;
  stats: PickemStats | null;
  groupStage: PlayGroupStage | null;
  leaderboard: RankedEntry[];
}

/** Todo lo de un evento público: cuadro, grupos, gráficas y ranking. Null si no existe. */
export async function getPredictionEventPage(
  pickem: PickemRepository,
  stages: PickemStageRepository,
  leaderboard: LeaderboardReader,
  slug: string,
): Promise<PredictionEventPage | null> {
  const event = await findPublicEvent(pickem, slug);
  if (!event) return null;
  const [bracket, stats, groupStage, entries] = await Promise.all([
    getLiveBracket(pickem, event.slug, stages),
    getPickemStats(pickem, event.slug),
    getLiveGroupStage(pickem, stages, event.slug),
    leaderboard.leaderboard(event.id),
  ]);
  return { event, bracket, stats, groupStage, leaderboard: rankLeaderboard(entries) };
}
