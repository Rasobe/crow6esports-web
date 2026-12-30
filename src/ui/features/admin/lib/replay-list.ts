import type { ReceivedGame, ReceivedGameStatus } from "@/domain/tournaments/received-game";

const newestFirst = (a: ReceivedGame, b: ReceivedGame) =>
  Date.parse(b.receivedAt) - Date.parse(a.receivedAt);

/** De qué partido es: el que confirmó el staff o, si no, el que dice quien la subió. */
export const replayMatchId = ({ placement, onAirMatchId }: ReceivedGame): string | null =>
  placement?.matchId ?? onAirMatchId;

/** Por partido, con el último primero; dentro, por partida y al final las que no cuentan. */
export function sortReplays(
  replays: readonly ReceivedGame[],
  numbers: ReadonlyMap<string, number>,
): ReceivedGame[] {
  const matchNumber = (game: ReceivedGame) => numbers.get(replayMatchId(game) ?? "") ?? 0;
  return replays.toSorted(
    (a, b) =>
      matchNumber(b) - matchNumber(a) ||
      (a.placement?.number ?? Infinity) - (b.placement?.number ?? Infinity) ||
      newestFirst(a, b),
  );
}

export function countReplays(replays: readonly ReceivedGame[]): Record<ReceivedGameStatus, number> {
  const counts = { pending: 0, confirmed: 0, discarded: 0 };
  for (const { status } of replays) counts[status] += 1;
  return counts;
}

/**
 * Los nombres del juego que no se sabe de quién son en una partida que ya cuenta: o alguien juega con
 * otro nick, y sus números salen aparte, o ha jugado quien no está inscrito.
 */
export const strangersOf = ({ status, players }: ReceivedGame): string[] =>
  status === "confirmed" ? players.filter(({ publicId }) => !publicId).map(({ name }) => name) : [];
