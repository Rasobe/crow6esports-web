import type { ResultError } from "@/domain/brackets/bracket-advance";
import type { SeriesScore } from "@/domain/brackets/series";
import { scheduleMatches } from "@/domain/tournaments/match-schedule";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  applyTournamentResult,
  type TournamentMatch,
} from "@/domain/tournaments/tournament-bracket";
import type { Tournament } from "@/domain/tournaments/tournament";

export type ChangeResult<E> = { ok: true } | { ok: false; error: E | "busy" };

type Change<E> = { ok: true; changed: TournamentMatch[] } | { ok: false; error: E };

const MAX_ATTEMPTS = 5;

/** Lee, decide y guarda. Si otro ha cambiado los partidos entre medias, vuelve a empezar. */
export async function changeMatches<E>(
  repository: TournamentAdminRepository,
  tournamentId: string,
  decide: (matches: TournamentMatch[]) => Change<E>,
): Promise<ChangeResult<E>> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    // La revisión, antes que los partidos: al revés, un cambio entre las dos lecturas no se vería
    const revision = await repository.matchesRevision(tournamentId);
    const change = decide(await repository.listMatches(tournamentId));
    if (!change.ok) return change;
    if (await repository.saveMatches(tournamentId, change.changed, revision)) return { ok: true };
  }
  return { ok: false, error: "busy" };
}

/** Cierra un partido, mueve a los dos equipos y pone hora a los cruces que se completen. */
export function settleMatch(
  matches: readonly TournamentMatch[],
  matchId: string,
  score: SeriesScore,
  { isForfeit, startsAt, now }: { isForfeit: boolean; now: Date } & Pick<Tournament, "startsAt">,
): Change<ResultError> {
  const result = applyTournamentResult(matches, matchId, score);
  if (!result.ok) return result;
  const changed = result.changed.map((match) =>
    match.id === matchId ? { ...match, isForfeit } : match,
  );
  return { ok: true, changed: scheduleMatches(changed, matches, startsAt, now) };
}
