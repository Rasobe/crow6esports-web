import { applySeriesResult, type ResultError } from "@/domain/brackets/bracket-advance";
import { buildBracket, type BracketTeam } from "@/domain/brackets/bracket-builder";
import type { BracketFormat, Series, SeriesScore } from "@/domain/brackets/series";
import {
  buildSwissRound,
  lastSwissRound,
  pairSwissRound,
  swissQualified,
  swissRoundBlocker,
  swissStandings,
  type SwissRecord,
  type SwissRoundError,
} from "@/domain/brackets/swiss";
import type { GameScore } from "./match-report";
import type { Tournament } from "./tournament";

/** Una serie del torneo; `eventId` es el torneo y los equipos son inscripciones. */
export interface TournamentMatch extends Series {
  /** Grupo del suizo (0 o 1); el cuadro usa siempre el 0. */
  groupIndex: number;
  /** A quién daba la IA como ganador; null si no hay predicción. */
  aiWinnerId: string | null;
  /** Cuándo dijo cada equipo que está en la sala; null si no lo ha hecho. */
  readyAAt: string | null;
  readyBAt: string | null;
  /** Ganado porque el rival no apareció. */
  isForfeit: boolean;
  /** Marcador de cada partida; null si el resultado lo puso un admin. */
  games: GameScore[] | null;
}

type BracketRules = Pick<Tournament, "id" | "bestOf" | "grandFinalReset">;
type SwissTournament = BracketRules & { swiss: NonNullable<Tournament["swiss"]> };

const inGroup = (series: readonly Series[], groupIndex: number): TournamentMatch[] =>
  series.map((item) => ({
    ...item,
    groupIndex,
    aiWinnerId: null,
    readyAAt: null,
    readyBAt: null,
    isForfeit: false,
    games: null,
  }));

/**
 * El cuadro completo. En doble eliminación con reset hay una segunda final, sin equipos hasta
 * que gane la primera quien viene del lower.
 */
export function buildTournamentBracket(
  tournament: BracketRules,
  format: BracketFormat,
  teams: readonly BracketTeam[],
  createId: () => string,
): TournamentMatch[] {
  const { upper, lower, final } = tournament.bestOf;
  const series = buildBracket(tournament.id, teams, {
    format,
    bestOf: { upper, lower, final },
    createId,
  });
  const grandFinal = series.find((item) => item.side === "final");
  if (format === "double_elim" && tournament.grandFinalReset && grandFinal) {
    series.push({ ...grandFinal, id: createId(), round: 2 });
  }
  return inGroup(series, 0);
}

const finals = (matches: readonly TournamentMatch[]) => ({
  first: matches.find((match) => match.side === "final" && match.round === 1),
  reset: matches.find((match) => match.side === "final" && match.round === 2),
});

/** Con reset, la primera final solo decide si la gana quien llega invicto del upper (equipo A). */
export function tournamentChampion(matches: readonly TournamentMatch[]): string | null {
  const { first, reset } = finals(matches);
  if (!first?.winnerId) return null;
  return reset?.teamAId ? reset.winnerId : first.winnerId;
}

export type MatchResult =
  { ok: true; changed: TournamentMatch[] } | { ok: false; error: ResultError };

/**
 * Cierra una serie y mueve a ganador y perdedor. Se puede corregir mientras no se haya generado
 * ni jugado nada a partir de ella.
 */
export function applyTournamentResult(
  matches: readonly TournamentMatch[],
  matchId: string,
  score: SeriesScore,
): MatchResult {
  const match = matches.find((item) => item.id === matchId);
  if (match?.side === "swiss") {
    const isStale = matches.some(
      (item) =>
        item.side !== "swiss" || (item.groupIndex === match.groupIndex && item.round > match.round),
    );
    if (isStale) return { ok: false, error: "downstream_started" };
  }

  const result = applySeriesResult(matches, matchId, score);
  if (!result.ok) return result;
  const byId = new Map(matches.map((item) => [item.id, item]));
  const changed = result.changed.map((item) => ({ ...byId.get(item.id)!, ...item }));

  const { first, reset } = finals(matches);
  if (!reset || matchId !== first?.id) return { ok: true, changed };
  if (reset.status === "finished") return { ok: false, error: "downstream_started" };
  const needsReset = score.scoreB > score.scoreA;
  const teams = needsReset
    ? { teamAId: first.teamAId, teamBId: first.teamBId }
    : { teamAId: null, teamBId: null };
  return { ok: true, changed: [...changed, { ...reset, ...teams }] };
}

/** Reparto en serpiente por seed: 1 al A, 2 y 3 al B, 4 y 5 al A… */
export const swissGroupOf = (seed: number, groups: number): number =>
  groups === 1 ? 0 : Math.floor(seed / 2) % 2;

export interface SwissGroup {
  index: number;
  matches: TournamentMatch[];
  standings: SwissRecord[];
  blocker: SwissRoundError | null;
}

export function swissGroups(
  { swiss }: Pick<SwissTournament, "swiss">,
  teams: readonly BracketTeam[],
  matches: readonly TournamentMatch[],
): SwissGroup[] {
  return Array.from({ length: swiss.groups }, (_, index) => {
    const ofGroup = matches.filter((match) => match.side === "swiss" && match.groupIndex === index);
    const standings = swissStandings(
      teams.filter((team) => swissGroupOf(team.seed, swiss.groups) === index),
      ofGroup,
      swiss,
    );
    // Un número impar de equipos no frena el suizo: uno descansa
    const blocker = swissRoundBlocker(ofGroup, standings);
    return {
      index,
      matches: ofGroup,
      standings,
      blocker: blocker === "odd_teams" ? null : blocker,
    };
  });
}

export type SwissRoundResult =
  | { ok: true; matches: TournamentMatch[] }
  | { ok: false; error: SwissRoundError | "swiss_pairing_failed" };

/**
 * Si los equipos vivos son impares, descansa el peor que aún no lo haya hecho y se lleva la
 * victoria: una serie terminada sin rival.
 */
function pickBye(group: SwissGroup): SwissRecord | null {
  const alive = group.standings.filter((record) => record.status === "alive");
  if (alive.length % 2 === 0) return null;
  const rested = new Set(
    group.matches.filter((match) => !match.teamBId).map((match) => match.teamAId),
  );
  return alive.findLast((record) => !rested.has(record.teamId)) ?? alive.at(-1)!;
}

/** La siguiente ronda de todos los grupos a la vez; un grupo que ya ha terminado se salta. */
export function buildNextSwissRound(
  tournament: SwissTournament,
  teams: readonly BracketTeam[],
  matches: readonly TournamentMatch[],
  createId: () => string,
): SwissRoundResult {
  const groups = swissGroups(tournament, teams, matches);
  const stuck = groups.find((group) => group.blocker && group.blocker !== "swiss_finished");
  if (stuck) return { ok: false, error: stuck.blocker! };
  const open = groups.filter((group) => !group.blocker);
  if (open.length === 0) return { ok: false, error: "swiss_finished" };

  const created: TournamentMatch[] = [];
  for (const group of open) {
    const bye = pickBye(group);
    const pairs = pairSwissRound(group.standings.filter((record) => record !== bye));
    if (!pairs) return { ok: false, error: "swiss_pairing_failed" };
    const options = { bestOf: tournament.bestOf.swiss, createId };
    const round = lastSwissRound(group.matches) + 1;
    const series = buildSwissRound(tournament.id, round, pairs, options);
    if (bye) {
      const [rest] = buildSwissRound(tournament.id, round, [[bye.teamId, bye.teamId]], options);
      series.push({
        ...rest!,
        position: pairs.length,
        teamBId: null,
        winnerId: bye.teamId,
        status: "finished",
      });
    }
    created.push(...inGroup(series, group.index));
  }
  return { ok: true, matches: created };
}

/**
 * Clasificados en orden de seed para el cuadro. Con 2 grupos se alternan (A1, B1, A2, B2…), de
 * modo que la primera ronda cruza siempre a los dos. Null si el suizo no ha terminado.
 */
export function swissPlayoffSeeds(groups: readonly SwissGroup[]): BracketTeam[] | null {
  if (groups.some((group) => group.blocker !== "swiss_finished")) return null;
  const qualified = groups.map((group) => swissQualified(group.standings));
  const longest = Math.max(...qualified.map((group) => group.length));
  return Array.from({ length: longest }, (_, rank) =>
    qualified.flatMap((group) => group[rank]?.teamId ?? []),
  )
    .flat()
    .map((id, index) => ({ id, seed: index + 1 }));
}

/** Mínimo de participantes para poder generar los partidos. */
export function minParticipants(tournament: Pick<Tournament, "format" | "swiss">): number {
  if (tournament.format === "single_elim") return 2;
  return 4 * (tournament.swiss?.groups ?? 1);
}
