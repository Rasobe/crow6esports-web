import { seriesPath, type SeriesResult } from "@/domain/tournaments/caster-sheet";
import type { BroadcastRepository } from "@/domain/tournaments/broadcast";
import type { PublicEntry } from "@/domain/tournaments/entry";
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

export interface CasterTeam {
  entry: PublicEntry;
  /** Su balance en este torneo. */
  record: EntryRecord | null;
  path: SeriesResult[];
  /** Los torneos acabados antes que este; null si no tiene equipo ni jugador con perfil. */
  career: { summary: CareerSummary; tournaments: PastTournament[] } | null;
}

export interface CasterSheet {
  page: TournamentPage;
  broadcast: BroadcastSnapshot;
  match: TournamentMatch | null;
  teams: [CasterTeam, CasterTeam] | null;
  /** La predicción de la IA para la serie; null si aún no la hay. */
  forecast: SeriesForecast | null;
}

/** Cuántos torneos anteriores se enseñan; el resumen los cuenta todos. */
const PAST_SHOWN = 5;

/** El historial del equipo; en 1v1, el del jugador. */
async function historyOf(directory: TournamentDirectory, entry: PublicEntry) {
  if (entry.teamId) return getTeamTournamentHistory(directory, entry.teamId);
  const [player] = entry.players;
  if (entry.players.length === 1 && player?.publicId) {
    return getPlayerTournamentHistory(directory, player.publicId);
  }
  return null;
}

async function careerOf(
  directory: TournamentDirectory,
  entry: PublicEntry,
  currentSlug: string,
): Promise<CasterTeam["career"]> {
  const history = await historyOf(directory, entry);
  if (!history) return null;
  const past = history.items
    .filter((item) => item.slug !== currentSlug && item.status === "finished")
    .toSorted((a, b) => b.startsAt.localeCompare(a.startsAt));
  return {
    summary: careerSummary(past.flatMap((item) => (item.record ? [item.record] : []))),
    tournaments: past.slice(0, PAST_SHOWN).map((item) => ({
      slug: item.slug,
      name: item.name,
      startsAt: item.startsAt,
      place: item.record?.place ?? null,
      placeTo: item.record?.placeTo ?? null,
    })),
  };
}

/** La que se pide; si no, la que está en antena. */
const pickMatch = (
  matches: readonly TournamentMatch[],
  requestedId: string | null,
  onAirId: string | null,
) =>
  matches.find((match) => match.id === requestedId) ??
  matches.find((match) => match.id === onAirId) ??
  null;

/**
 * La hoja de quien comenta una serie: plantillas, cómo ha llegado cada equipo en este torneo y su
 * palmarés anterior. Null si el torneo no existe.
 */
export async function getCasterSheet(
  directory: TournamentDirectory,
  broadcasts: BroadcastRepository,
  forecasts: SeriesForecastRepository,
  slug: string,
  requestedId: string | null,
): Promise<CasterSheet | null> {
  const loaded = await getBroadcastPage(directory, broadcasts, slug);
  if (!loaded) return null;
  const { page, broadcast } = loaded;
  const match = pickMatch(page.matches, requestedId, broadcast.state.matchId);
  const a = page.entries.find((entry) => entry.id === match?.teamAId);
  const b = page.entries.find((entry) => entry.id === match?.teamBId);
  if (!match || !a || !b) return { page, broadcast, match, teams: null, forecast: null };

  const standings = tournamentStandings(
    page.matches,
    page.entries.map((entry) => entry.id),
  );
  const teamOf = async (entry: PublicEntry): Promise<CasterTeam> => ({
    entry,
    record: standings.find((record) => record.entryId === entry.id) ?? null,
    path: seriesPath(page.matches, entry.id),
    career: await careerOf(directory, entry, slug).catch((error: unknown) => {
      console.error("A caster sheet history could not be read", error);
      return null;
    }),
  });
  const forecastOf = async () =>
    forecastFor(await forecasts.listByTournament(page.tournament.id), match);
  const [teamA, teamB, forecast] = await Promise.all([
    teamOf(a),
    teamOf(b),
    forecastOf().catch((error: unknown) => {
      console.error("A caster sheet forecast could not be read", error);
      return null;
    }),
  ]);
  return { page, broadcast, match, teams: [teamA, teamB], forecast };
}
