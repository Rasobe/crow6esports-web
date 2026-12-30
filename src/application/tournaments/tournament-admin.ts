import type { ResultError } from "@/domain/brackets/bracket-advance";
import type { SeriesScore } from "@/domain/brackets/series";
import type { SwissRoundError } from "@/domain/brackets/swiss";
import { isParticipant, toBracketTeams, type TournamentEntry } from "@/domain/tournaments/entry";
import type { RegistrationError } from "@/domain/tournaments/registration";
import { isPlayable } from "@/domain/tournaments/match-check-in";
import type { EvidenceFiles } from "@/domain/tournaments/match-evidence";
import { numberMatches } from "@/domain/tournaments/match-number";
import { createMatchRoom } from "@/domain/tournaments/match-room";
import { scheduleMatches } from "@/domain/tournaments/match-schedule";
import { isValidSecondDay, scheduleSecondDay, secondDayOf } from "@/domain/tournaments/second-day";
import { currentSeeding, proposeSeeding } from "@/domain/tournaments/seeding";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  buildNextSwissRound,
  buildTournamentBracket,
  minParticipants,
  swissGroups,
  swissPlayoffSeeds,
  tournamentChampion,
  type SwissGroup,
  type TournamentMatch,
} from "@/domain/tournaments/tournament-bracket";
import {
  canChangeStatus,
  isValidDeadline,
  MIN_CAPACITY,
  maxCapacity,
  isReservedSlug,
  slugFromName,
  type NewTournament,
  type Tournament,
  type TournamentSettings,
  type TournamentStatus,
} from "@/domain/tournaments/tournament";
import { changeMatches, settleMatch, type ChangeResult } from "./change-matches";

export type TournamentAdminError =
  | ResultError
  | RegistrationError
  | SwissRoundError
  | "invalid_capacity"
  | "invalid_deadline"
  | "invalid_second_day"
  | "not_private"
  | "slug_taken"
  | "wrong_status"
  | "unknown_entry"
  | "not_enough_entries"
  | "no_champion"
  | "matches_played"
  | "not_swiss"
  | "swiss_unfinished"
  | "swiss_pairing_failed"
  | "already_played"
  | "busy"
  | "confirm_name";

export type AdminResult<T = void> =
  { ok: true; value: T } | { ok: false; error: TournamentAdminError };

const ok = <T>(value: T): AdminResult<T> => ({ ok: true, value });
const done: AdminResult = { ok: true, value: undefined };
const toAdminResult = (result: ChangeResult<TournamentAdminError>): AdminResult =>
  result.ok ? done : result;
const fail = (error: TournamentAdminError): AdminResult<never> => ({ ok: false, error });

type Repository = TournamentAdminRepository;

const hasValidCapacity = (
  capacity: number,
  { format, swiss }: Pick<Tournament, "format" | "swiss">,
) => capacity >= MIN_CAPACITY && capacity <= maxCapacity(format, swiss?.groups ?? 1);

/** Un torneo privado lleva siempre el código en el enlace; uno público, solo si el nombre se repite. */
export async function createTournament(
  repository: Repository,
  draft: Omit<NewTournament, "slug">,
  createCode: () => string,
): Promise<AdminResult<Tournament>> {
  if (!hasValidCapacity(draft.capacity, draft)) return fail("invalid_capacity");
  if (!isValidDeadline(draft)) return fail("invalid_deadline");
  if (!isValidSecondDay(draft)) return fail("invalid_second_day");
  const data = { ...draft, secondDayStartsAt: secondDayOf(draft) };
  const base = slugFromName(draft.name);
  const withCode = () => `${base}-${createCode()}`;
  const created =
    (await repository.create({
      ...data,
      slug: draft.isPrivate || isReservedSlug(base) ? withCode() : base,
    })) ?? (await repository.create({ ...data, slug: withCode() }));
  return created ? ok(created) : fail("slug_taken");
}

const isOpen = (tournament: Tournament) =>
  tournament.status === "registration" || tournament.status === "check_in";

/** La base de datos y el formulario escriben la misma hora de formas distintas. */
const isSameTime = (a: string | null, b: string | null) =>
  (a && Date.parse(a)) === (b && Date.parse(b));

export async function updateTournamentSettings(
  repository: Repository,
  tournament: Tournament,
  settings: TournamentSettings,
): Promise<AdminResult> {
  if (!hasValidCapacity(settings.capacity, tournament)) return fail("invalid_capacity");
  if (!isValidDeadline(settings)) return fail("invalid_deadline");
  const { format } = tournament;
  if (!isValidSecondDay({ ...settings, format })) return fail("invalid_second_day");
  const secondDayStartsAt = secondDayOf({ ...settings, format });
  await repository.updateSettings(tournament.id, { ...settings, secondDayStartsAt });
  if (
    tournament.status === "live" &&
    !isSameTime(tournament.secondDayStartsAt, secondDayStartsAt)
  ) {
    // Solo si cambia: guardar otro ajuste no deshace las horas retocadas a mano
    const moved = await changeMatches<TournamentAdminError>(
      repository,
      tournament.id,
      (matches) => ({ ok: true, changed: scheduleSecondDay(matches, secondDayStartsAt) }),
    );
    if (!moved.ok) return moved;
  }
  if (isOpen(tournament)) await repository.fillVacancies(tournament.id);
  return done;
}

export async function changeTournamentStatus(
  repository: Repository,
  tournament: Tournament,
  status: TournamentStatus,
): Promise<AdminResult> {
  if (!canChangeStatus(tournament.status, status)) return fail("wrong_status");
  if (status === "finished") {
    const matches = await repository.listMatches(tournament.id);
    if (!tournamentChampion(matches)) return fail("no_champion");
  }
  await repository.updateStatus(tournament.id, status);
  return done;
}

type MatchFiles = Pick<EvidenceFiles, "removeForMatch">;

/** Las capturas y los archivos del chat: sin sus partidos ya no habría forma de encontrarlos. */
async function removeMatchFiles(files: MatchFiles, matches: readonly { id: string }[]) {
  for (const { id } of matches) await files.removeForMatch(id);
}

/** Borrarlo se lleva inscripciones y partidos: hay que escribir su nombre. */
export async function deleteTournament(
  repository: Repository,
  files: MatchFiles,
  tournament: Tournament,
  confirmation: string,
): Promise<AdminResult> {
  if (confirmation.trim() !== tournament.name) return fail("confirm_name");
  await removeMatchFiles(files, await repository.listMatches(tournament.id));
  await repository.remove(tournament.id);
  return done;
}

async function findEntry(repository: Repository, tournament: Tournament, entryId: string) {
  const entries = await repository.listEntries(tournament);
  return entries.find((entry) => entry.id === entryId);
}

export async function reviewEntry(
  repository: Repository,
  tournament: Tournament,
  entryId: string,
  accept: boolean,
): Promise<AdminResult> {
  if (!isOpen(tournament)) return fail("wrong_status");
  if (!(await findEntry(repository, tournament, entryId))) return fail("unknown_entry");
  const error = await repository.reviewEntry(entryId, accept);
  return error ? fail(error) : done;
}

const TEST_NAME = /^Equipo de prueba (\d+)$/;

/** Para probar un torneo sin gente: solo en uno privado, sin pasarse de las plazas libres. */
export async function addTestEntries(
  repository: Repository,
  tournament: Tournament,
  count: number,
  now: Date,
): Promise<AdminResult> {
  if (!tournament.isPrivate) return fail("not_private");
  if (!isOpen(tournament)) return fail("wrong_status");
  const entries = await repository.listEntries(tournament);
  const free = tournament.capacity - entries.filter((entry) => entry.status === "accepted").length;
  if (free <= 0) return fail("tournament_full");
  // Siguen la numeración aunque se haya dejado fuera a alguno
  const last = Math.max(0, ...entries.map(({ name }) => Number(TEST_NAME.exec(name)?.[1] ?? 0)));
  const names = Array.from(
    { length: Math.min(count, free) },
    (_, index) => `Equipo de prueba ${last + index + 1}`,
  );
  await repository.addTestEntries(tournament.id, names, now.toISOString());
  return done;
}

export async function setEntryCheckIn(
  repository: Repository,
  tournament: Tournament,
  entryId: string,
  checkedIn: boolean,
  now: Date,
): Promise<AdminResult> {
  if (tournament.status !== "check_in") return fail("wrong_status");
  const entry = await findEntry(repository, tournament, entryId);
  if (!entry) return fail("unknown_entry");
  if (entry.status !== "accepted") return fail("not_accepted");
  await repository.setCheckIn(entryId, checkedIn ? now.toISOString() : null);
  return done;
}

/** Deja fuera a los aceptados sin check-in; con aprobación automática entra la lista de espera. */
export async function dropNoShows(
  repository: Repository,
  tournament: Tournament,
): Promise<AdminResult> {
  if (tournament.status !== "check_in") return fail("wrong_status");
  const entries = await repository.listEntries(tournament);
  const absent = entries.filter((entry) => entry.status === "accepted" && !entry.checkedInAt);
  for (const entry of absent) {
    const error = await repository.reviewEntry(entry.id, false);
    if (error) return fail(error);
  }
  return done;
}

/** `positions` trae el número que el admin puso a cada inscripción; null vuelve a la propuesta. */
export async function saveSeeding(
  repository: Repository,
  tournament: Tournament,
  positions: ReadonlyMap<string, number> | null,
): Promise<AdminResult> {
  if (!isOpen(tournament)) return fail("wrong_status");
  const entries = await repository.listEntries(tournament);
  const accepted = entries.filter((entry) => entry.status === "accepted");
  const ordered = positions
    ? currentSeeding(accepted).sort(
        (a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity) || 0,
      )
    : proposeSeeding(accepted);
  await repository.saveSeeds(
    tournament.id,
    ordered.map((entry) => entry.id),
  );
  return done;
}

/** Genera el cuadro o la primera ronda del suizo con quien hizo check-in, y empieza el torneo. */
export async function startTournament(
  repository: Repository,
  tournament: Tournament,
  createId: () => string,
  now = new Date(),
): Promise<AdminResult> {
  if (tournament.status !== "check_in") return fail("wrong_status");
  const entries = await repository.listEntries(tournament);
  const ordered = currentSeeding(
    entries.filter((entry) => isParticipant(entry) && !entry.disqualifiedAt),
  );
  if (ordered.length < minParticipants(tournament)) return fail("not_enough_entries");
  const teams = ordered.map((entry, index) => ({ id: entry.id, seed: index + 1 }));

  let matches: TournamentMatch[];
  if (tournament.format === "swiss") {
    if (!tournament.swiss) return fail("not_swiss");
    const { swiss } = tournament;
    const round = buildNextSwissRound({ ...tournament, swiss }, teams, [], createId);
    if (!round.ok) return round;
    matches = round.matches;
  } else {
    const bracket = buildTournamentBracket(tournament, tournament.format, teams, createId);
    const secondDay = secondDayOf(tournament);
    const later = new Map(
      (secondDay ? scheduleSecondDay(bracket, secondDay) : []).map((match) => [match.id, match]),
    );
    matches = bracket.map((match) => later.get(match.id) ?? match);
  }

  await repository.saveSeeds(
    tournament.id,
    teams.map((team) => team.id),
  );
  // Por si un intento anterior se quedó a medias antes de cambiar el estado
  await repository.removeMatches(tournament.id);
  await repository.addMatches(scheduleMatches(matches, [], tournament.startsAt, now));
  await repository.updateStatus(tournament.id, "live");
  return done;
}

/** Vuelve al check-in y borra los partidos, solo si no se ha jugado ninguno. */
export async function undoStart(
  repository: Repository,
  files: MatchFiles,
  tournament: Tournament,
): Promise<AdminResult> {
  if (tournament.status !== "live") return fail("wrong_status");
  const matches = await repository.listMatches(tournament.id);
  if (matches.some((match) => match.scoreA !== null)) return fail("matches_played");
  await repository.updateStatus(tournament.id, "check_in");
  await removeMatchFiles(files, matches);
  await repository.removeMatches(tournament.id);
  return done;
}

export async function generateNextRound(
  repository: Repository,
  tournament: Tournament,
  createId: () => string,
  now = new Date(),
): Promise<AdminResult> {
  if (tournament.status !== "live") return fail("wrong_status");
  const { swiss } = tournament;
  if (!swiss) return fail("not_swiss");
  const [entries, matches] = await Promise.all([
    repository.listEntries(tournament),
    repository.listMatches(tournament.id),
  ]);
  const round = buildNextSwissRound(
    { ...tournament, swiss },
    toBracketTeams(entries),
    matches,
    createId,
  );
  if (!round.ok) return round;
  await repository.addMatches(scheduleMatches(round.matches, [], tournament.startsAt, now));
  return done;
}

export async function createPlayoffs(
  repository: Repository,
  tournament: Tournament,
  createId: () => string,
  now = new Date(),
): Promise<AdminResult> {
  if (tournament.status !== "live") return fail("wrong_status");
  const { swiss } = tournament;
  if (!swiss) return fail("not_swiss");
  const [entries, matches] = await Promise.all([
    repository.listEntries(tournament),
    repository.listMatches(tournament.id),
  ]);
  if (matches.some((match) => match.side !== "swiss")) return fail("wrong_status");
  const seeds = swissPlayoffSeeds(swissGroups({ swiss }, toBracketTeams(entries), matches));
  if (!seeds) return fail("swiss_unfinished");
  if (seeds.length < (swiss.playoffFormat === "double_elim" ? 4 : 2)) {
    return fail("not_enough_entries");
  }
  const bracket = buildTournamentBracket(tournament, swiss.playoffFormat, seeds, createId);
  await repository.addMatches(scheduleMatches(bracket, [], tournament.startsAt, now));
  return done;
}

/** Los partidos en los que un cambio pone o quita a algún equipo. */
const movedTeams = (
  matches: readonly TournamentMatch[],
  changed: readonly TournamentMatch[],
): string[] => {
  const byId = new Map(matches.map((match) => [match.id, match]));
  return changed
    .filter((match) => {
      const before = byId.get(match.id);
      return before?.teamAId !== match.teamAId || before.teamBId !== match.teamBId;
    })
    .map((match) => match.id);
};

export async function recordMatchResult(
  repository: Repository,
  tournament: Tournament,
  matchId: string,
  score: SeriesScore,
  now = new Date(),
): Promise<AdminResult> {
  if (tournament.status !== "live") return fail("wrong_status");
  const result = await changeMatches<TournamentAdminError>(
    repository,
    tournament.id,
    async (matches) => {
      const change = settleMatch(matches, matchId, score, { startsAt: tournament.startsAt, now });
      if (!change.ok) return change;
      const started = await repository.listStartedMatches(tournament.id);
      // El equipo que entrara heredaría las partidas ya apuntadas del que sale
      const isReplacingPlayers = movedTeams(matches, change.changed).some((id) => started.has(id));
      return isReplacingPlayers ? { ok: false, error: "downstream_started" } : change;
    },
  );
  return toAdminResult(result);
}

/** Cambia la hora de un partido sin jugar, aunque aún no tenga a sus dos equipos. */
export async function setMatchTime(
  repository: Repository,
  tournament: Tournament,
  matchId: string,
  startsAt: string,
): Promise<AdminResult> {
  if (tournament.status !== "live") return fail("wrong_status");
  const result = await changeMatches<TournamentAdminError>(repository, tournament.id, (matches) => {
    const match = matches.find((item) => item.id === matchId);
    if (!match) return { ok: false, error: "not_found" };
    if (match.status === "finished") return { ok: false, error: "already_played" };
    return { ok: true, changed: [{ ...match, startsAt }] };
  });
  return toAdminResult(result);
}

/** Cambia el nombre y la contraseña de la sala de un partido sin jugar. */
export async function renewMatchRoom(
  repository: Repository,
  tournament: Tournament,
  matchId: string,
  randomCode: (length: number) => string,
): Promise<AdminResult> {
  if (tournament.status !== "live") return fail("wrong_status");
  const matches = await repository.listMatches(tournament.id);
  const match = matches.find((item) => item.id === matchId);
  if (!match) return fail("not_found");
  if (!isPlayable(match)) return fail("teams_missing");
  const number = numberMatches(matches).get(matchId)!;
  await repository.replaceRoom(match, createMatchRoom(number, randomCode));
  return done;
}

export interface TournamentAdminDetail {
  tournament: Tournament;
  entries: TournamentEntry[];
  matches: TournamentMatch[];
  /** Vacío si el formato no es suizo. */
  groups: SwissGroup[];
  champion: TournamentEntry | null;
}

export async function getTournamentAdminDetail(
  repository: Repository,
  slug: string,
): Promise<TournamentAdminDetail | null> {
  const tournament = await repository.findBySlug(slug);
  if (!tournament) return null;
  const [entries, matches] = await Promise.all([
    repository.listEntries(tournament),
    repository.listMatches(tournament.id),
  ]);
  const { swiss } = tournament;
  const championId = tournamentChampion(matches);
  return {
    tournament,
    entries,
    matches,
    groups:
      swiss && matches.length > 0 ? swissGroups({ swiss }, toBracketTeams(entries), matches) : [],
    champion: entries.find((entry) => entry.id === championId) ?? null,
  };
}
