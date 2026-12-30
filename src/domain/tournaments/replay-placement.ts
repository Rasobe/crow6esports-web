import type { SeriesSlot } from "@/domain/brackets/series";
import type { LiveGames } from "./broadcast";
import { placementOptions, winnerSlot } from "./game-placement";
import type { GameScore } from "./match-report";
import type { ReceivedGame } from "./received-game";
import type { TournamentMatch } from "./tournament-bracket";

type ReplayMatch = Pick<
  TournamentMatch,
  "id" | "bestOf" | "status" | "teamAId" | "teamBId" | "scoreA" | "scoreB" | "games"
>;
type Placed = Pick<ReceivedGame, "placement" | "winner">;

/** Los goles de la partida en el orden de la serie. */
export const gameScoreAs = (
  { goals }: Pick<ReceivedGame, "goals">,
  blueSlot: SeriesSlot,
): GameScore =>
  blueSlot === "a" ? { a: goals.blue, b: goals.orange } : { a: goals.orange, b: goals.blue };

/**
 * Qué partida de una serie ya cerrada es la de una repetición; null si no cuadra con ninguna. Con el
 * marcador de cada partida tiene que coincidir en goles; sin él, basta con que su ganador tenga
 * todavía una victoria sin datos.
 */
export function replayNumber(
  match: ReplayMatch,
  liveGames: LiveGames,
  confirmed: readonly Placed[],
  game: Pick<ReceivedGame, "goals" | "winner">,
  blueSlot: SeriesSlot,
): number | null {
  const placed = confirmed.filter(({ placement }) => placement?.matchId === match.id);
  if (match.games) {
    const score = gameScoreAs(game, blueSlot);
    const taken = new Set(placed.map(({ placement }) => placement!.number));
    const index = match.games.findIndex(
      ({ a, b }, position) => a === score.a && b === score.b && !taken.has(position + 1),
    );
    return index === -1 ? null : index + 1;
  }
  const winner = winnerSlot(game, blueSlot);
  const wins = placed.filter((item) => winnerSlot(item, item.placement!.blueSlot) === winner);
  if (wins.length >= ((winner === "a" ? match.scoreA : match.scoreB) ?? 0)) return null;
  return placementOptions(match, liveGames, confirmed, winner).attach;
}

/** Cuántas partidas se jugaron en una serie cerrada. */
export const gamesPlayed = ({ scoreA, scoreB }: Pick<TournamentMatch, "scoreA" | "scoreB">) =>
  (scoreA ?? 0) + (scoreB ?? 0);
