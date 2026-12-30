import { matchPlayers } from "@/domain/tournaments/game-matching";
import { gameIdentity, type GamePlayer, type GameSide } from "@/domain/tournaments/received-game";
import type { ReplayGame } from "@/domain/tournaments/replay-header";

/** Un fichero elegido y aún sin enviar. */
export interface PickedReplay {
  file: string;
  /** La cabecera y lo que cuenta; null si no se puede leer. */
  read: { header: Blob; game: ReplayGame } | null;
}

const keyOf = ({ file, read }: PickedReplay): string =>
  read ? `${read.game.startedAt}\n${gameIdentity(read.game)}` : file;

/** Las que no se sabe cuándo se jugaron, al final. */
const startOf = ({ read }: PickedReplay): number =>
  read?.game.startedAt ? Date.parse(read.game.startedAt) : Number.MAX_SAFE_INTEGER;

/** Las nuevas detrás de las que ya estaban. Elegir otra vez la misma partida no la repite. */
export function addPicked(
  current: readonly PickedReplay[],
  added: readonly PickedReplay[],
): PickedReplay[] {
  const byKey = new Map([...current, ...added].toReversed().map((item) => [keyOf(item), item]));
  return [...byKey.values()].toReversed().toSorted((a, b) => startOf(a) - startOf(b));
}

const NO_ACCOUNTS = { confirmed: new Map<string, string>(), trackers: new Map<string, string>() };

/** Si alguno de la partida se llama como alguien de la serie: si no, puede ser otro fichero. */
export const hasSeriesPlayer = (
  { players }: Pick<ReplayGame, "players">,
  names: readonly string[],
): boolean =>
  matchPlayers(
    players,
    { players: names.map((name) => ({ publicId: name, displayName: name })) },
    NO_ACCOUNTS,
  ).size > 0;

/** Los de un lado, con quien más puntos hizo primero. */
export const sidePlayers = (
  { players }: Pick<ReplayGame, "players">,
  side: GameSide,
): GamePlayer[] =>
  players.filter((player) => player.side === side).toSorted((a, b) => b.score - a.score);
