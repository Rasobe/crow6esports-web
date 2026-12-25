import type { ResultError } from "@/domain/brackets/bracket-advance";
import type { SeriesScore } from "@/domain/brackets/series";
import type { GameScore } from "@/domain/tournaments/match-report";
import { scheduleMatches } from "@/domain/tournaments/match-schedule";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  applyTournamentResult,
  type TournamentMatch,
} from "@/domain/tournaments/tournament-bracket";
import type { Tournament } from "@/domain/tournaments/tournament";

export type ChangeResult<E> = { ok: true } | { ok: false; error: E | "busy" };

export type Change<E> = { ok: true; changed: TournamentMatch[] } | { ok: false; error: E };

// Al acabar una ronda pueden confirmarse a la vez los resultados de todas sus series
const MAX_ATTEMPTS = 20;
const MAX_WAIT_MS = 40;

/** Al azar, para que quienes han chocado no vuelvan a hacerlo a la vez. */
const waitTurn = () =>
  new Promise<void>((resolve) => setTimeout(resolve, Math.random() * MAX_WAIT_MS));

/** Lee, decide y guarda. Si otro ha cambiado los partidos entre medias, vuelve a empezar. */
export async function changeMatches<E>(
  repository: TournamentAdminRepository,
  tournamentId: string,
  decide: (matches: TournamentMatch[]) => Change<E> | Promise<Change<E>>,
): Promise<ChangeResult<E>> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    // La revisión, antes que los partidos: al revés, un cambio entre las dos lecturas no se vería
    const revision = await repository.matchesRevision(tournamentId);
    const change = await decide(await repository.listMatches(tournamentId));
    if (!change.ok) return change;
    if (change.changed.length === 0) return { ok: true };
    if (await repository.saveMatches(tournamentId, change.changed, revision)) return { ok: true };
    await waitTurn();
  }
  return { ok: false, error: "busy" };
}

interface SettleOptions extends Pick<Tournament, "startsAt"> {
  now: Date;
  isForfeit?: boolean;
  games?: GameScore[] | null;
}

/** Cierra un partido, mueve a los dos equipos y pone hora a los cruces que se completen. */
export function settleMatch(
  matches: readonly TournamentMatch[],
  matchId: string,
  score: SeriesScore,
  { startsAt, now, isForfeit = false, games = null }: SettleOptions,
): Change<ResultError> {
  const result = applyTournamentResult(matches, matchId, score);
  if (!result.ok) return result;
  const changed = result.changed.map((match) =>
    match.id === matchId ? { ...match, isForfeit, games } : match,
  );
  return { ok: true, changed: scheduleMatches(changed, matches, startsAt, now) };
}
