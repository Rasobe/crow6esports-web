import type { SeriesSlot } from "@/domain/brackets/series";
import type { BroadcastRepository } from "@/domain/tournaments/broadcast";
import {
  blueSlotOf,
  confirmedAccounts,
  type LineupPlayer,
} from "@/domain/tournaments/game-matching";
import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import { getBroadcastPage, type BroadcastSnapshot } from "./broadcast";
import type { TournamentPage } from "./tournaments";

export interface OnAirFeedDeps {
  games: Pick<ReceivedGameRepository, "findTournamentByKey" | "listGames" | "listTrackerAccounts">;
  directory: TournamentDirectory;
  broadcasts: BroadcastRepository;
}

export interface OnAirFeed {
  page: TournamentPage;
  broadcast: BroadcastSnapshot;
  /** El equipo que va de azul según quién está jugando; null si no se sabe. */
  blueSlot: SeriesSlot | null;
}

/** Lo que necesita el marcador de OBS para seguir solo la serie en antena. Null: clave no válida. */
export async function getOnAirFeed(
  { games, directory, broadcasts }: OnAirFeedDeps,
  key: string,
  lineup: readonly LineupPlayer[],
): Promise<OnAirFeed | null> {
  const tournament = await games.findTournamentByKey(key);
  if (!tournament) return null;
  const found = await getBroadcastPage(directory, broadcasts, tournament.slug);
  if (!found) throw new Error(`The tournament ${tournament.slug} could not be read`);
  const { matchId } = found.broadcast.state;
  const match = found.page.matches.find(({ id }) => id === matchId);
  if (!match || lineup.length === 0) return { ...found, blueSlot: null };
  const [confirmed, trackers] = await Promise.all([
    games.listGames(tournament.id, ["confirmed"]),
    games.listTrackerAccounts(tournament.id),
  ]);
  const accounts = { confirmed: confirmedAccounts(confirmed), trackers };
  const { entries } = found.page;
  return { ...found, blueSlot: blueSlotOf(lineup, match, { entries, accounts }) };
}
