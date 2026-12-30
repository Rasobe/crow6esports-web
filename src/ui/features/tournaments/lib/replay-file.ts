import { GAME_SIDES, type GamePlayer } from "@/domain/tournaments/received-game";
import {
  readReplayHeader,
  REPLAY_PREFIX_BYTES,
  replayHeaderBytes,
  type ReplayGame,
} from "@/domain/tournaments/replay-header";
import { sidePlayers, type PickedReplay } from "./replay-preview";

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

/** Solo la cabecera, unos 15 KB de los 2 MB: ahí están el marcador y los números de cada uno. */
export async function readPicked(file: File): Promise<PickedReplay> {
  const unreadable = { file: file.name, read: null };
  try {
    const size = replayHeaderBytes(await bytesOf(file.slice(0, REPLAY_PREFIX_BYTES)));
    if (size === null) return unreadable;
    const header = file.slice(0, size);
    const game = readReplayHeader(await bytesOf(header));
    return game ? { file: file.name, read: { header, game } } : unreadable;
  } catch {
    return unreadable;
  }
}

const PLAYER_STATS = ["goals", "assists", "saves", "score"] as const;

function playerRow(player: GamePlayer): HTMLTableRowElement {
  const row = document.createElement("tr");
  const name = document.createElement("th");
  name.scope = "row";
  name.textContent = player.name;
  const cells = PLAYER_STATS.map((stat) => {
    const cell = document.createElement("td");
    cell.textContent = String(player[stat]);
    return cell;
  });
  row.append(name, ...cells);
  return row;
}

/** Rellena `ReplaySides` con una partida. */
export function fillSides(card: HTMLElement, game: ReplayGame) {
  for (const side of GAME_SIDES) {
    card
      .querySelector(`[data-side="${side}"] tbody`)!
      .replaceChildren(...sidePlayers(game, side).map(playerRow));
  }
}

/** El marcador de una partida, con quien gana destacado. */
export function fillScore(card: HTMLElement, game: ReplayGame) {
  for (const side of GAME_SIDES) {
    const goals = card.querySelector<HTMLElement>(`[data-goals="${side}"]`)!;
    goals.textContent = String(game.goals[side]);
    goals.toggleAttribute("data-winner", game.winner === side);
  }
}
