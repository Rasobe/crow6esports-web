import type { SeriesSlot } from "@/domain/brackets/series";
import type { TournamentEntry } from "./entry";
import { matchAs, type KnownAccounts } from "./game-matching";
import type { GameScore } from "./match-report";
import type { ReplayGame } from "./replay-header";
import { gameScoreAs } from "./replay-placement";
import type { TournamentMatch } from "./tournament-bracket";

/** Lo que puede ir mal el reloj de un PC. */
const CLOCK_SKEW_MS = 2 * 60_000;

/** Desde cuándo puede haberse jugado: los dos en la sala o, si es antes, la hora del partido. */
function opensAt({
  startsAt,
  readyAAt,
  readyBAt,
}: Pick<TournamentMatch, "startsAt" | "readyAAt" | "readyBAt">): number | null {
  const start = startsAt ? Date.parse(startsAt) : Infinity;
  const ready = readyAAt && readyBAt ? Math.max(Date.parse(readyAAt), Date.parse(readyBAt)) : start;
  const opens = Math.min(start, ready);
  return Number.isFinite(opens) ? opens : null;
}

interface ProofContext {
  match: Pick<TournamentMatch, "id" | "teamAId" | "teamBId" | "startsAt" | "readyAAt" | "readyBAt">;
  entries: readonly Pick<TournamentEntry, "id" | "name" | "tag" | "players">[];
  accounts: KnownAccounts;
  now: Date;
}

/**
 * Si las repeticiones demuestran ese resultado, sin que el rival tenga que confirmarlo: una por
 * partida y en orden, jugadas durante esta serie, con los dos equipos reconocidos y los mismos
 * goles. Con cualquier duda, se espera al rival como siempre.
 */
export function provesResult(
  replays: readonly ReplayGame[],
  games: readonly GameScore[],
  { match, entries, accounts, now }: ProofContext,
): boolean {
  const opens = opensAt(match);
  if (opens === null || replays.length === 0 || replays.length !== games.length) return false;
  const inOrder = replays
    .map((game) => ({ game, start: game.startedAt ? Date.parse(game.startedAt) : NaN }))
    .toSorted((one, other) => one.start - other.start);
  return inOrder.every(({ game, start }, index) => {
    const isInTime = start >= opens - CLOCK_SKEW_MS && start <= now.getTime() + CLOCK_SKEW_MS;
    // Tan seguidas son la misma partida: así las cuenta también `compareWithKnown`
    const previous = inOrder[index - 1]?.start ?? -Infinity;
    if (!isInTime || start - previous <= CLOCK_SKEW_MS) return false;
    const played = games[index]!;
    return (["a", "b"] as const satisfies readonly SeriesSlot[]).some((blueSlot) => {
      const score = gameScoreAs(game, blueSlot);
      return (
        score.a === played.a &&
        score.b === played.b &&
        matchAs(game, match, blueSlot, { entries, accounts }).isSure
      );
    });
  });
}
