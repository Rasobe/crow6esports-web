import type { ResultError } from "@/domain/brackets/bracket-advance";
import { isParticipant, type PublicEntry } from "@/domain/tournaments/entry";
import { forfeitScore, isPlayable } from "@/domain/tournaments/match-check-in";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Tournament } from "@/domain/tournaments/tournament";
import { changeMatches, settleMatch, type Change, type ChangeResult } from "./change-matches";

type DisqualifyError = ResultError | "wrong_status" | "unknown_entry";

export const disqualifiedIds = (
  entries: readonly Pick<PublicEntry, "id" | "disqualifiedAt">[],
): ReadonlySet<string> =>
  new Set(entries.filter((entry) => entry.disqualifiedAt).map((entry) => entry.id));

/** El partido por jugar de un equipo descalificado, si ya tiene rival. */
const findLost = (matches: readonly TournamentMatch[], out: ReadonlySet<string>) =>
  matches.find(
    (match) => isPlayable(match) && (out.has(match.teamAId!) || out.has(match.teamBId!)),
  );

export const hasDisqualifiedMatch = (
  matches: readonly TournamentMatch[],
  out: ReadonlySet<string>,
): boolean => findLost(matches, out) !== undefined;

/**
 * Da al rival los partidos de los descalificados. Sigue hasta que no queda ninguno: perder en el
 * cuadro superior lleva a otro partido en el inferior. Los que aún no tienen rival se cierran
 * cuando llegue.
 */
export function forfeitDisqualified(
  matches: readonly TournamentMatch[],
  out: ReadonlySet<string>,
  { startsAt }: Pick<Tournament, "startsAt">,
  now: Date,
): Change<ResultError> {
  const changed = new Map<string, TournamentMatch>();
  let current = matches;
  for (let match = findLost(current, out); match; match = findLost(current, out)) {
    const winner = out.has(match.teamAId!) ? "b" : "a";
    const result = settleMatch(current, match.id, forfeitScore(match, winner), {
      isForfeit: true,
      startsAt,
      now,
    });
    if (!result.ok) return result;
    for (const item of result.changed) changed.set(item.id, item);
    current = current.map((item) => changed.get(item.id) ?? item);
  }
  return { ok: true, changed: [...changed.values()] };
}

export const settleDisqualified = (
  repository: TournamentAdminRepository,
  tournament: Tournament,
  out: ReadonlySet<string>,
  now: Date,
): Promise<ChangeResult<ResultError>> =>
  changeMatches<ResultError>(repository, tournament.id, (matches) =>
    forfeitDisqualified(matches, out, tournament, now),
  );

/** Para descalificar a un equipo o retirar a uno que se va con el torneo en juego. */
export async function disqualifyEntry(
  repository: TournamentAdminRepository,
  tournament: Tournament,
  entryId: string,
  now: Date,
): Promise<ChangeResult<DisqualifyError>> {
  if (tournament.status !== "live") return { ok: false, error: "wrong_status" };
  const entries = await repository.listEntries(tournament);
  const entry = entries.find((item) => item.id === entryId);
  if (!entry || !isParticipant(entry)) return { ok: false, error: "unknown_entry" };
  // Primero la marca: si los partidos no se pudieran cerrar ahora, se cierran al abrir el torneo
  await repository.setDisqualified(entryId, now.toISOString());
  return settleDisqualified(
    repository,
    tournament,
    new Set([...disqualifiedIds(entries), entryId]),
    now,
  );
}

/** Puede volver a jugar. Los partidos que perdió se quedan así: los corrige un admin. */
export async function readmitEntry(
  repository: TournamentAdminRepository,
  tournament: Tournament,
  entryId: string,
): Promise<ChangeResult<DisqualifyError>> {
  if (tournament.status === "finished") return { ok: false, error: "wrong_status" };
  const entries = await repository.listEntries(tournament);
  if (!entries.some((item) => item.id === entryId)) return { ok: false, error: "unknown_entry" };
  await repository.setDisqualified(entryId, null);
  return { ok: true };
}
