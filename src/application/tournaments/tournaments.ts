import { isBracketSeries } from "@/domain/brackets/series";
import { canManageTeam, isTeamId, type Team } from "@/domain/teams/team";
import type { TeamAccount, TeamDirectory } from "@/domain/teams/team.repository";
import { bracketForecast, type BracketForecast } from "@/domain/tournaments/bracket-prediction";
import { toBracketTeams, type PublicEntry } from "@/domain/tournaments/entry";
import { numberMatches } from "@/domain/tournaments/match-number";
import {
  isPastDeadline,
  isRegistrationOpen,
  needsCheckIn,
  RegistrationWriteError,
  validateRoster,
  type EntryStatus,
  type RegistrationError,
  type RosterError,
  type RosterSelection,
} from "@/domain/tournaments/registration";
import {
  podiumOf,
  tournamentStandings,
  tournamentTotals,
  type EntryRecord,
} from "@/domain/tournaments/standings";
import type { TournamentStats } from "@/domain/tournaments/tournament-stats";
import { needsTeam, type Tournament } from "@/domain/tournaments/tournament";
import {
  swissGroups,
  tournamentChampion,
  type SwissGroup,
  type TournamentMatch,
} from "@/domain/tournaments/tournament-bracket";
import type {
  EditableRoster,
  MyEntry,
  MyTournament,
  TournamentAccount,
  TournamentDirectory,
} from "@/domain/tournaments/tournament.repository";

import type { LiveGames } from "@/domain/tournaments/broadcast";

export interface TournamentPage {
  tournament: Tournament;
  entries: PublicEntry[];
  matches: TournamentMatch[];
  /** Vacío si el formato no es suizo o aún no ha empezado. */
  groups: SwissGroup[];
  champion: PublicEntry | null;
  /** Los tres primeros, solo con el torneo terminado. */
  podium: (Omit<EntryRecord, "entryId"> & { entry: PublicEntry })[];
  /** Series, partidas y goles de todo el torneo. */
  totals: ReturnType<typeof tournamentTotals>;
  /** Lo que predijo la IA; null si no hay predicción. */
  forecast: (BracketForecast & { champion: PublicEntry }) | null;
  /** Quién ganó cada partida de las series que se están jugando; solo si se han cargado. */
  liveGames?: ReadonlyMap<string, LiveGames>;
  /** De las partidas seguidas en la retransmisión; null si no hay ninguna o no se han cargado. */
  stats?: TournamentStats | null;
}

export const listPublicTournaments = (directory: TournamentDirectory): Promise<Tournament[]> =>
  directory.listPublic();

export async function getTournamentPage(
  directory: TournamentDirectory,
  slug: string,
): Promise<TournamentPage | null> {
  const tournament = await directory.findBySlug(slug);
  if (!tournament) return null;
  const [entries, matches] = await Promise.all([
    directory.listEntries(slug),
    directory.listMatches(slug),
  ]);
  const { swiss } = tournament;
  const championId = tournamentChampion(matches);
  const forecast = bracketForecast(matches);
  const predicted = entries.find((entry) => entry.id === forecast?.championId);
  return {
    tournament,
    entries,
    // La segunda final solo existe si hay que jugarla
    matches: matches.filter(
      (match) =>
        !isBracketSeries(match) || match.side !== "final" || match.round === 1 || match.teamAId,
    ),
    groups:
      swiss && matches.length > 0 ? swissGroups({ swiss }, toBracketTeams(entries), matches) : [],
    champion: entries.find((entry) => entry.id === championId) ?? null,
    podium:
      tournament.status === "finished"
        ? podiumOf(
            tournamentStandings(
              matches,
              entries.map((entry) => entry.id),
            ),
          ).flatMap(({ entryId, ...record }) => {
            const entry = entries.find((item) => item.id === entryId);
            return entry ? [{ ...record, entry }] : [];
          })
        : [],
    totals: tournamentTotals(matches),
    forecast: forecast && predicted ? { ...forecast, champion: predicted } : null,
  };
}

export interface TournamentMatchPage extends TournamentPage {
  match: TournamentMatch;
  /** El que lleva en la URL, desde 1. */
  number: number;
}

/** La página de un partido. Un descanso del suizo no tiene. */
export async function getTournamentMatchPage(
  directory: TournamentDirectory,
  slug: string,
  number: number,
): Promise<TournamentMatchPage | null> {
  const page = await getTournamentPage(directory, slug);
  if (!page) return null;
  const numbers = numberMatches(page.matches);
  const match = page.matches.find((item) => numbers.get(item.id) === number);
  if (!match || (match.status === "finished" && !match.teamBId)) return null;
  return { ...page, match, number };
}

export interface TournamentPlayer {
  entries: MyEntry[];
  /** Los equipos que puede inscribir ahora, con su plantilla. */
  teams: Team[];
  /** Los equipos sin inscribir en los que está, pero que inscribe otro. */
  joinedTeams: Team[];
  /** El equipo de cada inscripción suya, por su id, mientras aún se puede cambiar algo. */
  entryTeams: ReadonlyMap<string, Team>;
  /** Sus inscripciones que aún puede cambiar: hasta la fecha límite o el check-in. */
  rosters: EditableRoster[];
}

const canEditRosters = (
  tournament: Pick<Tournament, "mode" | "status" | "registrationClosesAt">,
  entries: MyEntry[],
  now: Date,
) =>
  !isPastDeadline(tournament, now) &&
  (tournament.status === "registration" || tournament.status === "check_in") &&
  needsTeam(tournament.mode) &&
  entries.some((entry) => entry.canManage && entry.checkedInAt === null);

/** Lo que el jugador que ha entrado tiene y puede hacer en el torneo. */
export async function getTournamentPlayer(
  account: TournamentAccount,
  teamAccount: TeamAccount,
  teamDirectory: TeamDirectory,
  tournament: Pick<Tournament, "slug" | "mode" | "status" | "registrationClosesAt">,
  now: Date,
): Promise<TournamentPlayer> {
  const canRegister = isRegistrationOpen(tournament, now) && needsTeam(tournament.mode);
  const isBeforeStart = tournament.status === "registration" || tournament.status === "check_in";
  const [entries, mine] = await Promise.all([
    account.myEntries(tournament.slug),
    isBeforeStart && needsTeam(tournament.mode) ? teamAccount.listMine() : [],
  ]);
  // La inscripción copia el nombre, que es único entre equipos
  const entryIds = new Map(entries.map((entry) => [entry.name, entry.id]));
  const needed = mine.filter((team) => canRegister || entryIds.has(team.name));
  const [found, rosters] = await Promise.all([
    Promise.all(
      needed.map(async ({ id, name, role }) => ({
        entryId: entryIds.get(name),
        canManage: canManageTeam(role),
        team: await teamDirectory.findById(id),
      })),
    ),
    canEditRosters(tournament, entries, now) ? account.myRosterOptions(tournament.slug) : [],
  ]);
  const unregistered = (isMine: boolean) =>
    found.flatMap(({ entryId, canManage, team }) =>
      team && !entryId && canManage === isMine ? [team] : [],
    );
  return {
    entries,
    teams: unregistered(true),
    joinedTeams: unregistered(false),
    entryTeams: new Map(
      found.flatMap(({ entryId, team }) => (team && entryId ? [[entryId, team] as const] : [])),
    ),
    rosters,
  };
}

/** `registrationClosesAt` solo se busca con la inscripción abierta: después ya no cambia nada. */
export type MyTournamentItem = MyTournament & Pick<Tournament, "registrationClosesAt">;

export interface MyTournaments {
  /** Por jugar o en juego, el más cercano primero. */
  active: MyTournamentItem[];
  /** Terminados, el más reciente primero. */
  finished: MyTournamentItem[];
}

export async function getMyTournaments(
  account: TournamentAccount,
  directory: Pick<TournamentDirectory, "findBySlug">,
): Promise<MyTournaments> {
  const mine = await account.myTournaments();
  const all = (
    await Promise.all(
      mine.map(async (item) => {
        const tournament =
          item.status === "registration" ? await directory.findBySlug(item.slug) : null;
        return { ...item, registrationClosesAt: tournament?.registrationClosesAt ?? null };
      }),
    )
  ).toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
  return {
    active: all.filter((item) => item.status !== "finished"),
    finished: all.filter((item) => item.status === "finished").reverse(),
  };
}

/** Cuántos check-in tiene pendientes, para el aviso del menú de cuenta. */
export const countPendingCheckIns = async (account: TournamentAccount): Promise<number> =>
  (await account.myTournaments()).filter(({ status, entry }) => needsCheckIn(status, entry)).length;

/** El primer partido sin terminar de alguna de esas inscripciones. */
export const nextMatchOf = (
  matches: readonly TournamentMatch[],
  entryIds: ReadonlySet<string>,
): TournamentMatch | null =>
  matches.find(
    (match) =>
      match.status !== "finished" &&
      [match.teamAId, match.teamBId].some((id) => id !== null && entryIds.has(id)),
  ) ?? null;

export type RegistrationResult<T = void> =
  { ok: true; value: T } | { ok: false; error: RegistrationError | RosterError };

/** Los rechazos conocidos de la base de datos se devuelven como resultado; el resto se propaga. */
async function attempt<T>(action: () => Promise<T>): Promise<RegistrationResult<T>> {
  try {
    return { ok: true, value: await action() };
  } catch (error) {
    if (error instanceof RegistrationWriteError) return { ok: false, error: error.code };
    throw error;
  }
}

/** El roster se comprueba aquí para explicar qué falla; la base de datos lo vuelve a comprobar. */
export async function registerTeam(
  directory: TournamentDirectory,
  account: TournamentAccount,
  teamDirectory: TeamDirectory,
  slug: string,
  teamId: string,
  roster: RosterSelection,
): Promise<RegistrationResult<EntryStatus>> {
  const [tournament, team] = await Promise.all([
    directory.findBySlug(slug),
    isTeamId(teamId) ? teamDirectory.findById(teamId) : null,
  ]);
  if (!tournament) return { ok: false, error: "tournament_not_found" };
  if (!team) return { ok: false, error: "not_manager" };
  const error = validateRoster(tournament.mode, roster, team.members);
  if (error) return { ok: false, error };
  return attempt(() => account.registerTeam(slug, teamId, roster));
}

export const registerSolo = (
  account: TournamentAccount,
  slug: string,
): Promise<RegistrationResult<EntryStatus>> => attempt(() => account.registerSolo(slug));

export const withdrawEntry = (
  account: TournamentAccount,
  entryId: string,
): Promise<RegistrationResult> => attempt(() => account.withdraw(entryId));

/** Cambia titulares y suplentes de una inscripción que aún no ha hecho el check-in. */
export async function updateEntryRoster(
  directory: TournamentDirectory,
  account: TournamentAccount,
  slug: string,
  entryId: string,
  roster: RosterSelection,
): Promise<RegistrationResult> {
  const [tournament, rosters] = await Promise.all([
    directory.findBySlug(slug),
    account.myRosterOptions(slug),
  ]);
  if (!tournament) return { ok: false, error: "tournament_not_found" };
  const editable = rosters.find((item) => item.entryId === entryId);
  if (!editable) return { ok: false, error: "roster_locked" };
  const members = editable.players.map(({ publicId }) => ({ publicId, plays: true }));
  const error = validateRoster(tournament.mode, roster, members);
  if (error) return { ok: false, error };
  return attempt(() => account.updateRoster(entryId, roster));
}

export const checkInEntry = (
  account: TournamentAccount,
  entryId: string,
): Promise<RegistrationResult> => attempt(() => account.checkIn(entryId));
