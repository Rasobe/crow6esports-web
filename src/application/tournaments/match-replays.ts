import {
  canAddReplay,
  normalizeReplayUrl,
  type MatchReplayRepository,
} from "@/domain/tournaments/match-replay";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { MyEntry } from "@/domain/tournaments/tournament.repository";
import { matchSeats } from "./match-desk";

export type ReplayError = "not_in_match" | "replay_closed" | "invalid_replay";

export type ReplayResult = { ok: true; removed: boolean } | { ok: false; error: ReplayError };

/**
 * Un jugador de uno de los dos equipos pone (o quita, con el campo vacío) el enlace a las
 * repeticiones de su equipo. Quién es sale de su sesión, nunca del formulario.
 */
export async function setMatchReplay(
  repository: MatchReplayRepository,
  match: Pick<TournamentMatch, "id" | "teamAId" | "teamBId" | "status" | "isForfeit">,
  entries: readonly MyEntry[],
  entryId: string,
  raw: string,
): Promise<ReplayResult> {
  const seat = matchSeats(match, entries).find(({ entry }) => entry.id === entryId);
  if (!seat) return { ok: false, error: "not_in_match" };
  if (!canAddReplay(match)) return { ok: false, error: "replay_closed" };
  if (raw.trim() === "") {
    await repository.deleteReplay(match.id, seat.slot);
    return { ok: true, removed: true };
  }
  const url = normalizeReplayUrl(raw);
  if (!url) return { ok: false, error: "invalid_replay" };
  await repository.saveReplay(match.id, seat.slot, url);
  return { ok: true, removed: false };
}
