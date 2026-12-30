import type { SeriesSlot } from "@/domain/brackets/series";

export type GameSide = "blue" | "orange";
export const GAME_SIDES = ["blue", "orange"] as const;

/** Lo que hizo un jugador en una partida, tal como lo cuenta Rocket League. */
export interface GamePlayerStats {
  score: number;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  demos: number;
}

export interface GamePlayer extends GamePlayerStats {
  /** Orden dentro de la partida: lo identifica al confirmarla. */
  position: number;
  side: GameSide;
  /** El nombre que lleva en el juego. */
  name: string;
  /** Su cuenta (`Epic|…`, `Steam|…`); null si el juego no la da. */
  account: string | null;
}

/** Una partida que manda el PC que retransmite. */
export interface SubmittedGame {
  /** El identificador del juego: distingue dos partidas con los mismos números. */
  guid: string;
  /** El nombre de cada equipo en el juego; vacío si nadie lo ha puesto. */
  teamNames: Record<GameSide, string>;
  goals: Record<GameSide, number>;
  winner: GameSide;
  isOvertime: boolean;
  players: GamePlayer[];
}

export type ReceivedGameStatus = "pending" | "confirmed" | "discarded";

export interface ReceivedPlayer extends GamePlayer {
  /** Quién es en la web; null si no se sabe o la partida no está confirmada. */
  publicId: string | null;
}

/** A qué partida corresponde: la serie, su número en ella y qué equipo iba de azul. */
export interface GamePlacement {
  matchId: string;
  number: number;
  blueSlot: SeriesSlot;
}

export interface ReceivedGame extends Omit<SubmittedGame, "guid" | "players"> {
  id: string;
  /** ISO 8601. */
  receivedAt: string;
  status: ReceivedGameStatus;
  /** Cuándo empezó, en ISO 8601; solo lo dice una repetición. */
  playedAt: string | null;
  /** El equipo inscrito que subió la repetición; null si la mandó el PC que retransmite. */
  uploadedBy: string | null;
  /** La serie en antena al llegar o, en una repetición, la que dice quien la sube. Null si ninguna. */
  onAirMatchId: string | null;
  /** Null mientras no esté confirmada. */
  placement: GamePlacement | null;
  players: ReceivedPlayer[];
}

export const otherSlot = (slot: SeriesSlot): SeriesSlot => (slot === "a" ? "b" : "a");

/** El equipo de la serie que jugaba de ese color. */
export const slotOf = (side: GameSide, blueSlot: SeriesSlot): SeriesSlot =>
  side === "blue" ? blueSlot : otherSlot(blueSlot);

/**
 * Lo que hace única a una partida. El identificador del juego no basta: no está claro que cambie
 * entre partidas de la misma sala, así que se añade cómo acabó. Los puntos no entran, porque el
 * juego los sigue sumando unos segundos tras el final.
 */
export function gameIdentity({ guid, goals, winner, players }: SubmittedGame): string {
  const lines = players
    .map((player) =>
      [
        player.side,
        player.account ?? player.name,
        player.goals,
        player.assists,
        player.saves,
        player.shots,
      ].join(":"),
    )
    .sort();
  return [guid, winner, goals.blue, goals.orange, ...lines].join("\n");
}

const MINUTE_MS = 60_000;
/** Lo que pueden diferir los relojes de dos PC. */
const CLOCK_SKEW_MS = 2 * MINUTE_MS;
/** De sobra para una partida con prórroga: la del PC que retransmite llega al acabar. */
const LONGEST_GAME_MS = 30 * MINUTE_MS;

/** Si una partida que empezó a esa hora puede ser la que llegó en ese momento, ya acabada. */
function endedBy(receivedAt: string, startedAt: string): boolean {
  const elapsed = Date.parse(receivedAt) - Date.parse(startedAt);
  return elapsed >= -CLOCK_SKEW_MS && elapsed <= LONGEST_GAME_MS;
}

const startedTogether = (one: string, other: string): boolean =>
  Math.abs(Date.parse(one) - Date.parse(other)) <= CLOCK_SKEW_MS;

const linesOf = (
  players: readonly GamePlayer[],
  read: (player: GamePlayer) => readonly (string | number)[],
): string =>
  players
    .map((player) => [player.side, ...read(player)].join(":"))
    .sort()
    .join("\n");

const hasSameGoals = (one: Pick<SubmittedGame, "goals">, other: Pick<SubmittedGame, "goals">) =>
  one.goals.blue === other.goals.blue && one.goals.orange === other.goals.orange;

/** Lo que hizo cada jugador, sin su nombre ni su cuenta: cada camino los escribe a su manera. */
const hasSameStats = (one: Pick<SubmittedGame, "players">, other: Pick<SubmittedGame, "players">) =>
  linesOf(one.players, ({ goals, assists, saves, shots }) => [goals, assists, saves, shots]) ===
  linesOf(other.players, ({ goals, assists, saves, shots }) => [goals, assists, saves, shots]);

/** Los mismos nombres con los mismos puntos: en dos partidas distintas no pasa. */
const hasSameScores = (
  one: Pick<SubmittedGame, "players">,
  other: Pick<SubmittedGame, "players">,
) =>
  linesOf(one.players, ({ name, score }) => [score, name]) ===
  linesOf(other.players, ({ name, score }) => [score, name]);

type KnownGame = Pick<
  ReceivedGame,
  "goals" | "players" | "playedAt" | "receivedAt" | "onAirMatchId" | "placement"
>;

export const isFromMatch = (
  { onAirMatchId, placement }: Pick<ReceivedGame, "onAirMatchId" | "placement">,
  matchId: string,
): boolean => (placement?.matchId ?? onAirMatchId) === matchId;

/**
 * Si una repetición es de una partida que ya está, del directo o de la repetición del otro equipo.
 * `maybe` es que podría serlo, pero los números no coinciden del todo: lo decide el staff.
 */
export function compareWithKnown(
  known: KnownGame,
  replay: Pick<SubmittedGame, "goals" | "players"> & { startedAt: string | null },
  matchId: string,
): "same" | "maybe" | "different" {
  if (!hasSameGoals(known, replay)) return "different";
  const { startedAt } = replay;
  if (hasSameStats(known, replay)) {
    // Con los mismos puntos es la misma aunque el reloj de un PC vaya mal
    if (!startedAt || hasSameScores(known, replay)) return "same";
    if (
      known.playedAt
        ? startedTogether(known.playedAt, startedAt)
        : endedBy(known.receivedAt, startedAt)
    ) {
      return "same";
    }
  }
  if (!startedAt || !isFromMatch(known, matchId)) return "different";
  // Una serie no tiene dos partidas a la vez
  if (known.playedAt) return startedTogether(known.playedAt, startedAt) ? "same" : "different";
  return endedBy(known.receivedAt, startedAt) ? "maybe" : "different";
}

/** Si la partida que manda el PC que retransmite ya había llegado en una repetición. */
export const isAlreadyUploaded = (
  known: Pick<ReceivedGame, "goals" | "players" | "playedAt">,
  game: Pick<SubmittedGame, "goals" | "players">,
  now: Date,
): boolean =>
  known.playedAt !== null &&
  hasSameGoals(known, game) &&
  hasSameStats(known, game) &&
  (hasSameScores(known, game) || endedBy(now.toISOString(), known.playedAt));

/** El MVP de la partida, como en el juego: quien más puntos hace del equipo que gana. */
export function gameMvp<T extends Pick<GamePlayer, "side" | "score">>(game: {
  winner: GameSide;
  players: readonly T[];
}): T | null {
  const winners = game.players.filter((player) => player.side === game.winner);
  return winners.toSorted((a, b) => b.score - a.score)[0] ?? null;
}

/** La conexión del PC que retransmite. */
export interface GameFeed {
  /** ISO 8601. */
  createdAt: string;
  /** ISO 8601. Null si todavía no se ha conectado nunca. */
  lastSeenAt: string | null;
}

/** El PC avisa cada minuto: con dos avisos perdidos se da por desconectado. */
export const FEED_SILENCE_MS = 150_000;

export const isFeedConnected = (feed: GameFeed | null, now: Date): boolean =>
  feed?.lastSeenAt != null && now.getTime() - Date.parse(feed.lastSeenAt) < FEED_SILENCE_MS;
