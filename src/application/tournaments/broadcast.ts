import type { SeriesSlot } from "@/domain/brackets/series";
import {
  addLiveGame,
  removeLastGame,
  type BroadcastRepository,
  type BroadcastState,
  type LiveGameError,
  type LiveGames,
  type LiveGamesResult,
} from "@/domain/tournaments/broadcast";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { getTournamentPage, type TournamentPage } from "./tournaments";

export type BroadcastError = LiveGameError | "wrong_status";
export type BroadcastResult = { ok: true } | { ok: false; error: BroadcastError };

interface Deps {
  broadcasts: BroadcastRepository;
  listMatches: (tournamentId: string) => Promise<TournamentMatch[]>;
}

interface GameDeps extends Deps {
  markReady: (matchId: string, slot: SeriesSlot) => Promise<void>;
}

/** La serie que se cambia y cuántas partidas veía apuntadas quien ha pulsado. */
export interface LiveGameTarget {
  matchId: string;
  seen: number;
}

const done: BroadcastResult = { ok: true };
const fail = (error: BroadcastError): BroadcastResult => ({ ok: false, error });

/** Lo que pinta la mesa, el scorebug y las páginas mientras se emite. */
export interface BroadcastSnapshot {
  state: BroadcastState;
  liveGames: ReadonlyMap<string, LiveGames>;
}

export async function getBroadcast(
  broadcasts: BroadcastRepository,
  tournamentId: string,
): Promise<BroadcastSnapshot> {
  const [state, liveGames] = await Promise.all([
    broadcasts.findState(tournamentId),
    broadcasts.listLiveGames(tournamentId),
  ]);
  return { state, liveGames };
}

/** La página pública del torneo con lo que se está emitiendo. */
export async function getBroadcastPage(
  directory: TournamentDirectory,
  broadcasts: BroadcastRepository,
  slug: string,
): Promise<{ page: TournamentPage; broadcast: BroadcastSnapshot } | null> {
  const page = await getTournamentPage(directory, slug);
  if (!page) return null;
  return { page, broadcast: await getBroadcast(broadcasts, page.tournament.id) };
}

/** La página con el marcador en vivo de las series que se están jugando. */
export async function withLiveGames<T extends TournamentPage>(
  broadcasts: BroadcastRepository,
  page: T,
): Promise<T> {
  if (page.tournament.status !== "live") return page;
  return { ...page, liveGames: await broadcasts.listLiveGames(page.tournament.id) };
}

/** Null quita la serie de antena. */
export async function putOnAir(
  { broadcasts, listMatches }: Deps,
  tournament: Pick<Tournament, "id">,
  matchId: string | null,
): Promise<BroadcastResult> {
  if (matchId !== null) {
    const matches = await listMatches(tournament.id);
    if (!matches.some((match) => match.id === matchId)) return fail("not_found");
  }
  const state = await broadcasts.findState(tournament.id);
  // Una serie nueva sale con los lados del cuadro
  const isSwapped = matchId === state.matchId ? state.isSwapped : false;
  await broadcasts.saveState(tournament.id, { ...state, matchId, isSwapped });
  return done;
}

export async function setBroadcastOptions(
  broadcasts: BroadcastRepository,
  tournament: Pick<Tournament, "id">,
  options: Pick<BroadcastState, "isSwapped" | "isHidden">,
): Promise<BroadcastResult> {
  const state = await broadcasts.findState(tournament.id);
  await broadcasts.saveState(tournament.id, {
    ...state,
    isSwapped: options.isSwapped,
    isHidden: options.isHidden,
  });
  return done;
}

type GameChange = (match: TournamentMatch, games: LiveGames) => LiveGamesResult;

async function changeLiveGames(
  { broadcasts, listMatches }: Deps,
  tournament: Pick<Tournament, "id" | "status">,
  { matchId, seen }: LiveGameTarget,
  change: GameChange,
): Promise<BroadcastResult> {
  if (tournament.status !== "live") return fail("wrong_status");
  const [matches, liveGames] = await Promise.all([
    listMatches(tournament.id),
    broadcasts.listLiveGames(tournament.id),
  ]);
  const match = matches.find((item) => item.id === matchId);
  if (!match) return fail("not_found");
  const previous = liveGames.get(matchId) ?? [];
  // Otro admin ya la ha apuntado o deshecho: repetirlo la contaría dos veces
  if (previous.length !== seen) return fail("busy");
  const result = change(match, previous);
  if (!result.ok) return result;
  const isSaved = await broadcasts.replaceLiveGames(tournament.id, matchId, previous, result.games);
  return isSaved ? done : fail("busy");
}

/** Si hay una partida jugada, los dos equipos están en la sala: cuentan también como listos. */
export async function recordLiveGame(
  deps: GameDeps,
  tournament: Pick<Tournament, "id" | "status">,
  target: LiveGameTarget,
  winner: SeriesSlot,
): Promise<BroadcastResult> {
  const result = await changeLiveGames(deps, tournament, target, (match, games) =>
    addLiveGame(match, games, winner),
  );
  if (result.ok && target.seen === 0) {
    await deps.markReady(target.matchId, "a");
    await deps.markReady(target.matchId, "b");
  }
  return result;
}

export const undoLiveGame = (
  deps: Deps,
  tournament: Pick<Tournament, "id" | "status">,
  target: LiveGameTarget,
): Promise<BroadcastResult> => changeLiveGames(deps, tournament, target, removeLastGame);
