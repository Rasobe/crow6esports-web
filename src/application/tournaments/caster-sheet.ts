import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import { tournamentStats, type TournamentStats } from "@/domain/tournaments/tournament-stats";
import type { BroadcastRepository } from "@/domain/tournaments/broadcast";
import {
  countByes,
  featuredSeries,
  meetingsOf,
  seriesPath,
  type SeriesMeeting,
  type SeriesResult,
} from "@/domain/tournaments/caster-sheet";
import type { EntryPlayer, PublicEntry } from "@/domain/tournaments/entry";
import {
  forecastFor,
  type SeriesForecast,
  type SeriesForecastRepository,
} from "@/domain/tournaments/series-forecast";
import {
  careerSummary,
  tournamentStandings,
  type CareerSummary,
  type EntryRecord,
} from "@/domain/tournaments/standings";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import { getBroadcastPage, type BroadcastSnapshot } from "./broadcast";
import { getPlayerTournamentHistory, getTeamTournamentHistory } from "./tournament-history";
import type { TournamentPage } from "./tournaments";

/** Un torneo anterior y el puesto en que acabó. */
export interface PastTournament {
  slug: string;
  name: string;
  startsAt: string;
  place: number | null;
  placeTo: number | null;
}

export interface CasterPlayer {
  player: EntryPlayer;
  /** Lo que ha hecho en los torneos acabados antes que este; null si no tiene perfil. */
  career: CareerSummary | null;
}

export interface CasterTeam {
  entry: PublicEntry;
  players: CasterPlayer[];
  /** Su balance en este torneo, con los descansos como victoria, igual que en la clasificación. */
  record: Pick<EntryRecord, "wins" | "losses"> | null;
  /** Rondas del suizo que ha descansado. */
  byes: number;
  path: SeriesResult[];
  /** Los torneos acabados antes que este; null si no tiene equipo ni jugador con perfil. */
  career: { summary: CareerSummary; tournaments: PastTournament[] } | null;
}

/** Una serie entre los dos en un torneo anterior; el marcador, en el orden de `teams`. */
export interface PastMeeting extends SeriesMeeting {
  tournament: string;
}

export interface CasterSheet {
  page: TournamentPage;
  broadcast: BroadcastSnapshot;
  match: TournamentMatch | null;
  teams: [CasterTeam, CasterTeam] | null;
  /** Las series entre los dos en torneos anteriores, la última primero. */
  meetings: PastMeeting[];
  /** La predicción de la IA para la serie; null si aún no la hay. */
  forecast: SeriesForecast | null;
  /** Los mejores del torneo hasta ahora; null si ninguna partida tiene datos. */
  stats: TournamentStats | null;
}

/** Cuántos torneos anteriores se enseñan; el resumen los cuenta todos. */
const PAST_SHOWN = 5;

type History = NonNullable<Awaited<ReturnType<typeof historyOf>>>;

/** El historial del equipo; en 1v1, el del jugador. */
async function historyOf(directory: TournamentDirectory, entry: PublicEntry) {
  if (entry.teamId) return getTeamTournamentHistory(directory, entry.teamId);
  const [player] = entry.players;
  if (entry.players.length === 1 && player?.publicId) {
    return getPlayerTournamentHistory(directory, player.publicId);
  }
  return null;
}

/** Los torneos ya acabados que no son este, el último primero. */
const pastOf = (history: Pick<History, "items">, currentSlug: string) =>
  history.items
    .filter((item) => item.slug !== currentSlug && item.status === "finished")
    .toSorted((a, b) => b.startsAt.localeCompare(a.startsAt));
type PastItems = ReturnType<typeof pastOf>;

const summaryOf = (past: PastItems): CareerSummary =>
  careerSummary(past.flatMap((item) => (item.record ? [item.record] : [])));

const careerOf = (past: PastItems): CasterTeam["career"] => ({
  summary: summaryOf(past),
  tournaments: past.slice(0, PAST_SHOWN).map((item) => ({
    slug: item.slug,
    name: item.name,
    startsAt: item.startsAt,
    place: item.record?.place ?? null,
    placeTo: item.record?.placeTo ?? null,
  })),
});

/** Los historiales de los dos equipos comparten torneos: cada cuadro se lee una sola vez. */
function withSharedMatches(directory: TournamentDirectory): TournamentDirectory {
  const cache = new Map<string, Promise<TournamentMatch[]>>();
  return {
    listPublic: () => directory.listPublic(),
    findBySlug: (slug) => directory.findBySlug(slug),
    listEntries: (slug) => directory.listEntries(slug),
    listForPlayer: (publicId) => directory.listForPlayer(publicId),
    listForTeam: (teamId) => directory.listForTeam(teamId),
    listMatches: (slug) => {
      const matches = cache.get(slug) ?? directory.listMatches(slug);
      cache.set(slug, matches);
      return matches;
    },
  };
}

/** Un dato de más que no se puede leer se queda en null: la hoja sale igual. */
const optional = <T>(what: string, promise: Promise<T>): Promise<T | null> =>
  promise.catch((error: unknown) => {
    console.error(`The ${what} of a caster sheet could not be read`, error);
    return null;
  });

async function pastMeetings(
  directory: TournamentDirectory,
  [pastA, pastB]: readonly [PastItems, PastItems],
): Promise<PastMeeting[]> {
  const shared = pastA.flatMap((item) => {
    const rival = pastB.find(({ slug }) => slug === item.slug);
    return rival && rival.entryId !== item.entryId ? [{ item, rivalId: rival.entryId }] : [];
  });
  const found = await Promise.all(
    shared.slice(0, PAST_SHOWN).map(async ({ item, rivalId }) =>
      meetingsOf(await directory.listMatches(item.slug), item.entryId, rivalId).map((meeting) => ({
        ...meeting,
        tournament: item.name,
      })),
    ),
  );
  return found.flat();
}

interface CasterDeps {
  directory: TournamentDirectory;
  broadcasts: BroadcastRepository;
  forecasts: SeriesForecastRepository;
  games: Pick<ReceivedGameRepository, "listGames">;
}

interface CasterRequest {
  slug: string;
  /** La serie elegida; sin ella se sigue la que está en antena. */
  matchId: string | null;
  /** False en los refrescos: el historial no cambia mientras se juega y es lo que más tarda. */
  hasHistory: boolean;
}

/**
 * La hoja de quien comenta: la serie elegida con sus plantillas, cómo ha llegado cada equipo, su
 * palmarés y sus cruces anteriores. Null si el torneo no existe.
 */
export async function getCasterSheet(
  { directory: source, broadcasts, forecasts, games }: CasterDeps,
  { slug, matchId, hasHistory }: CasterRequest,
): Promise<CasterSheet | null> {
  const directory = withSharedMatches(source);
  const loaded = await getBroadcastPage(directory, broadcasts, slug);
  if (!loaded) return null;
  const { page, broadcast } = loaded;
  const readStats = async () => {
    const confirmed = await optional("stats", games.listGames(page.tournament.id, ["confirmed"]));
    return tournamentStats(confirmed ?? [], page.matches, page.entries);
  };
  const match =
    page.matches.find((item) => item.id === matchId) ??
    featuredSeries(page.matches, broadcast.state.matchId, broadcast.liveGames);
  const a = page.entries.find((entry) => entry.id === match?.teamAId);
  const b = page.entries.find((entry) => entry.id === match?.teamBId);
  if (!match || !a || !b) {
    const stats = await readStats();
    return { page, broadcast, match, teams: null, meetings: [], forecast: null, stats };
  }

  const pastTournaments = async (entry: PublicEntry): Promise<PastItems | null> => {
    const history = hasHistory && (await optional("history", historyOf(directory, entry)));
    return history ? pastOf(history, slug) : null;
  };
  const playerOf = async (player: EntryPlayer): Promise<CasterPlayer> => {
    const history =
      hasHistory &&
      player.publicId &&
      (await optional("players", getPlayerTournamentHistory(directory, player.publicId)));
    return { player, career: history ? summaryOf(pastOf(history, slug)) : null };
  };
  const [pastA, pastB, playersA, playersB, saved, stats] = await Promise.all([
    pastTournaments(a),
    pastTournaments(b),
    Promise.all(a.players.map(playerOf)),
    Promise.all(b.players.map(playerOf)),
    optional("forecast", forecasts.listByTournament(page.tournament.id)),
    readStats(),
  ]);
  const meetings =
    pastA && pastB ? await optional("meetings", pastMeetings(directory, [pastA, pastB])) : null;

  const standings = tournamentStandings(
    page.matches,
    page.entries.map((entry) => entry.id),
  );
  const teamOf = (
    entry: PublicEntry,
    players: CasterPlayer[],
    past: PastItems | null,
  ): CasterTeam => {
    const record = standings.find((item) => item.entryId === entry.id);
    const byes = countByes(page.matches, entry.id);
    return {
      entry,
      players,
      record: record ? { wins: record.wins + byes, losses: record.losses } : null,
      byes,
      path: seriesPath(page.matches, entry.id),
      career: past && careerOf(past),
    };
  };
  return {
    page,
    broadcast,
    match,
    teams: [teamOf(a, playersA, pastA), teamOf(b, playersB, pastB)],
    meetings: meetings ?? [],
    forecast: forecastFor(saved ?? [], match),
    stats,
  };
}
