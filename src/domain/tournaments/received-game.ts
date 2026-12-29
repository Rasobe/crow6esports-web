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
  /** La serie que estaba en antena al llegar; null si no había ninguna. */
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
