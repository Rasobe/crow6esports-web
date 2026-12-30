import type { SeriesSlot } from "@/domain/brackets/series";
import { addLiveGame, type LiveGames } from "./broadcast";
import { slotOf, type ReceivedGame } from "./received-game";
import type { TournamentMatch } from "./tournament-bracket";

type SeriesState = Pick<
  TournamentMatch,
  "id" | "bestOf" | "status" | "teamAId" | "teamBId" | "scoreA" | "scoreB"
>;

export interface PlacementOptions {
  /** El número con el que se sumaría al marcador; null si la serie ya no admite más partidas. */
  add: number | null;
  /** La que ya está apuntada a mano, sin datos y con el mismo ganador; null si no hay. */
  attach: number | null;
}

/** Quién ganó la partida, como equipo de la serie. */
export const winnerSlot = (game: Pick<ReceivedGame, "winner">, blueSlot: SeriesSlot): SeriesSlot =>
  slotOf(game.winner, blueSlot);

/**
 * Dónde cabe una partida en su serie. Las dos salidas pueden valer a la vez: solo quien ha visto la
 * serie sabe si la partida ya la apuntó a mano o es una nueva con el mismo ganador.
 */
export function placementOptions(
  match: SeriesState,
  liveGames: LiveGames,
  confirmed: readonly Pick<ReceivedGame, "placement">[],
  winner: SeriesSlot,
): PlacementOptions {
  const taken = new Set(
    confirmed.flatMap(({ placement }) => (placement?.matchId === match.id ? placement.number : [])),
  );
  // Cerrada sin pasar por la mesa: se sabe cuántas partidas hubo, pero no quién ganó cada una
  const played = Math.max(liveGames.length, (match.scoreA ?? 0) + (match.scoreB ?? 0));
  const free = Array.from({ length: played }, (_, index) => index + 1).find(
    (number) => !taken.has(number) && (liveGames[number - 1] ?? winner) === winner,
  );
  return {
    add: addLiveGame(match, liveGames, winner).ok ? liveGames.length + 1 : null,
    attach: free ?? null,
  };
}
