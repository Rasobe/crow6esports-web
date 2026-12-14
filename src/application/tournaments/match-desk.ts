import type { ResultError } from "@/domain/brackets/bracket-advance";
import type { SeriesSlot } from "@/domain/brackets/series";
import {
  claimBlocker,
  forfeitScore,
  isPlayable,
  readyBlocker,
  type CheckInError,
} from "@/domain/tournaments/match-check-in";
import { reportsOf, type MatchReport } from "@/domain/tournaments/match-report";
import { createMatchRoom, type MatchRoom } from "@/domain/tournaments/match-room";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { MyEntry } from "@/domain/tournaments/tournament.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import { changeMatches, settleMatch, type ChangeResult } from "./change-matches";
import type { TournamentMatchPage } from "./tournaments";

export type MatchActionError = CheckInError | ResultError | "not_in_match" | "not_manager" | "busy";

/** Uno de los dos equipos del partido, visto por quien juega en él o lo gestiona. */
export interface MatchSeat {
  slot: SeriesSlot;
  entry: MyEntry;
}

export interface MatchDesk {
  /** Los dos si quien mira está en ambos equipos. */
  seats: MatchSeat[];
  room: MatchRoom;
  reports: MatchReport[];
}

type MatchPage = Pick<TournamentMatchPage, "tournament" | "match" | "number">;

export const matchSeats = (
  match: Pick<TournamentMatch, "teamAId" | "teamBId">,
  entries: readonly MyEntry[],
): MatchSeat[] =>
  (["a", "b"] as const).flatMap((slot) => {
    const id = slot === "a" ? match.teamAId : match.teamBId;
    const entry = entries.find((item) => item.id === id);
    return entry ? { slot, entry } : [];
  });

/** La sala se crea la primera vez que la mira uno de los dos equipos. */
async function openRoom(
  repository: TournamentAdminRepository,
  { match, number }: Pick<MatchPage, "match" | "number">,
  randomCode: (length: number) => string,
): Promise<MatchRoom> {
  return (
    (await repository.findRoom(match.id)) ??
    (await repository.addRoom(match, createMatchRoom(number, randomCode)))
  );
}

/** Null si quien mira no es de ninguno de los dos equipos o el partido no está por jugar. */
export async function getMatchDesk(
  repository: TournamentAdminRepository,
  { tournament, match, number }: MatchPage,
  entries: readonly MyEntry[],
  randomCode: (length: number) => string,
): Promise<MatchDesk | null> {
  const seats = matchSeats(match, entries);
  if (seats.length === 0 || tournament.status !== "live" || !isPlayable(match)) return null;
  const [room, reports] = await Promise.all([
    openRoom(repository, { match, number }, randomCode),
    repository.listReports(tournament.id),
  ]);
  return { seats, room, reports: reportsOf(reports, match.id) };
}

const closed = { ok: false, error: "match_closed" } as const;

/** "Estamos listos": lo puede decir cualquiera del equipo, no solo quien lo gestiona. */
export async function markMatchReady(
  repository: TournamentAdminRepository,
  { tournament, match }: Pick<MatchPage, "tournament" | "match">,
  entries: readonly MyEntry[],
  entryId: string,
  now: Date,
): Promise<ChangeResult<MatchActionError>> {
  if (tournament.status !== "live") return closed;
  const seat = matchSeats(match, entries).find(({ entry }) => entry.id === entryId);
  if (!seat) return { ok: false, error: "not_in_match" };
  const error = readyBlocker(match, now);
  if (error) return { ok: false, error };
  await repository.markReady(match.id, seat.slot);
  return { ok: true };
}

/** El rival no ha aparecido en la cortesía: gana el equipo presente y avanza. */
export async function claimMatch(
  repository: TournamentAdminRepository,
  tournament: Tournament,
  matchId: string,
  entries: readonly MyEntry[],
  entryId: string,
  now: Date,
): Promise<ChangeResult<MatchActionError>> {
  if (tournament.status !== "live") return closed;
  return changeMatches<MatchActionError>(repository, tournament.id, (matches) => {
    const match = matches.find((item) => item.id === matchId);
    const seat = match && matchSeats(match, entries).find(({ entry }) => entry.id === entryId);
    if (!match || !seat) return { ok: false, error: "not_in_match" };
    if (!seat.entry.canManage) return { ok: false, error: "not_manager" };
    const error = claimBlocker(match, seat.slot, tournament.courtesyMinutes, now);
    if (error) return { ok: false, error };
    return settleMatch(matches, matchId, forfeitScore(match, seat.slot), {
      isForfeit: true,
      startsAt: tournament.startsAt,
      now,
    });
  });
}
