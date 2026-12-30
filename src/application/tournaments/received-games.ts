import type { SeriesSlot } from "@/domain/brackets/series";
import type { LiveGames } from "@/domain/tournaments/broadcast";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import {
  canHoldGames,
  confirmedAccounts,
  guessMatch,
  matchAs,
  type GameMatch,
} from "@/domain/tournaments/game-matching";
import {
  placementOptions,
  winnerSlot,
  type PlacementOptions,
} from "@/domain/tournaments/game-placement";
import {
  isAlreadyUploaded,
  slotOf,
  type GameFeed,
  type ReceivedGame,
  type SubmittedGame,
} from "@/domain/tournaments/received-game";
import type {
  FeedTournament,
  ReceivedGameRepository,
  SubmitOutcome,
} from "@/domain/tournaments/received-game.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { tournamentStats } from "@/domain/tournaments/tournament-stats";
import type { BroadcastSnapshot } from "./broadcast";
import type { TournamentPage } from "./tournaments";

export type ReceivedGameError =
  "wrong_status" | "not_found" | "match_closed" | "series_decided" | "busy" | "invalid_player";
export type ReceivedGameResult = { ok: true } | { ok: false; error: ReceivedGameError };

const done: ReceivedGameResult = { ok: true };
const fail = (error: ReceivedGameError): ReceivedGameResult => ({ ok: false, error });

export type FeedReply =
  | { ok: true; tournament: FeedTournament; outcome?: SubmitOutcome }
  | { ok: false; error: "unauthorized" | "not_live" | "full" };

/** El PC que retransmite comprueba su clave y, de paso, dice que sigue ahí. */
export async function pingGameFeed(
  games: Pick<ReceivedGameRepository, "findTournamentByKey">,
  key: string,
): Promise<FeedReply> {
  const tournament = await games.findTournamentByKey(key);
  return tournament ? { ok: true, tournament } : { ok: false, error: "unauthorized" };
}

/** Guarda la partida como pendiente. Repetirla no la guarda dos veces. */
export async function receiveGame(
  games: Pick<ReceivedGameRepository, "findTournamentByKey" | "submit" | "listGames">,
  key: string,
  game: SubmittedGame,
  now: Date,
): Promise<FeedReply> {
  const reply = await pingGameFeed(games, key);
  if (!reply.ok) return reply;
  if (!reply.tournament.isLive) return { ok: false, error: "not_live" };
  // Llega tarde, por ejemplo tras un corte, y un jugador ya la había subido
  const known = await games.listGames(reply.tournament.id, ["pending", "confirmed", "discarded"]);
  if (known.some((item) => isAlreadyUploaded(item, game, now))) {
    return { ...reply, outcome: "duplicate" };
  }
  const outcome = await games.submit(reply.tournament.id, game);
  return outcome === "full" ? { ok: false, error: "full" } : { ...reply, outcome };
}

/** Una partida pendiente con la serie en la que encaja y lo que se puede hacer con ella. */
export interface GameReview {
  game: ReceivedGame;
  /** Null si no se sabe de qué serie es: la elige quien la revisa. */
  match: GameMatch | null;
  options: PlacementOptions;
}

export interface GameInbox {
  feed: GameFeed | null;
  pending: ReceivedGame[];
  /** Las confirmadas y las descartadas, de la más nueva a la más antigua. */
  reviewed: ReceivedGame[];
  /** La que se está revisando: la pedida o la más antigua. */
  review: GameReview | null;
  /** Las series a las que puede pertenecer una partida. */
  matches: TournamentMatch[];
}

/** Si no se puede cargar, la mesa sigue funcionando a mano. */
export const EMPTY_INBOX: GameInbox = {
  feed: null,
  pending: [],
  reviewed: [],
  review: null,
  matches: [],
};

export interface InboxRequest {
  gameId: string | null;
  /** La serie y el equipo azul que ha elegido quien revisa, en lugar de los propuestos. */
  as: { matchId: string; blueSlot: SeriesSlot } | null;
}

/** Las del PC que retransmite se revisan en la mesa; las que suben los jugadores, en su página. */
export type GameOrigin = "broadcast" | "replay";

interface InboxSource {
  entries: readonly TournamentEntry[];
  matches: readonly TournamentMatch[];
  broadcast: BroadcastSnapshot;
  origin: GameOrigin;
}

const NO_OPTIONS: PlacementOptions = { add: null, attach: null };

export async function getGameInbox(
  games: ReceivedGameRepository,
  tournament: Pick<Tournament, "id" | "status">,
  { entries, matches, broadcast, origin }: InboxSource,
  request: InboxRequest,
): Promise<GameInbox> {
  const [feed, all] = await Promise.all([
    games.findFeed(tournament.id),
    games.listGames(tournament.id, ["pending", "confirmed", "discarded"]),
  ]);
  const own = all.filter(({ uploadedBy }) => (uploadedBy !== null) === (origin === "replay"));
  const pending = own.filter((game) => game.status === "pending");
  const inbox = {
    feed,
    pending,
    reviewed: own.filter((game) => game.status !== "pending").reverse(),
    matches: matches.filter(canHoldGames),
  };
  const game = pending.find(({ id }) => id === request.gameId) ?? pending[0];
  if (!game) return { ...inbox, review: null };

  const confirmed = all.filter(({ status }) => status === "confirmed");
  const context = {
    matches,
    entries,
    isSwapped: broadcast.state.isSwapped && broadcast.state.matchId === game.onAirMatchId,
    accounts: {
      confirmed: confirmedAccounts(confirmed),
      trackers: await games.listTrackerAccounts(tournament.id),
    },
  };
  const chosen = request.as && inbox.matches.find(({ id }) => id === request.as!.matchId);
  const match =
    chosen && request.as
      ? matchAs(game, chosen, request.as.blueSlot, context)
      : guessMatch(game, context);
  const series = match && matches.find(({ id }) => id === match.matchId);
  const options =
    match && series
      ? placementOptions(
          series,
          broadcast.liveGames.get(series.id) ?? [],
          confirmed,
          winnerSlot(game, match.blueSlot),
        )
      : NO_OPTIONS;
  return { ...inbox, review: { game, match, options } };
}

interface ConfirmDeps {
  games: ReceivedGameRepository;
  listMatches: (tournamentId: string) => Promise<TournamentMatch[]>;
  listEntries: () => Promise<TournamentEntry[]>;
  listLiveGames: (tournamentId: string) => Promise<ReadonlyMap<string, LiveGames>>;
  markReady: (matchId: string, slot: SeriesSlot) => Promise<void>;
}

export interface ConfirmRequest {
  gameId: string;
  matchId: string;
  blueSlot: SeriesSlot;
  /** `add` la suma al marcador; `attach` solo guarda los datos de una que ya está apuntada. */
  mode: "add" | "attach";
  /** El número de partida que veía quien ha pulsado. */
  number: number;
  /** Quién es cada jugador, por su posición; quien no está en la web no sale. */
  players: ReadonlyMap<number, string>;
}

/** Cada jugador elegido es del equipo que le toca, y nadie sale dos veces. */
function arePlayersValid(
  game: ReceivedGame,
  match: TournamentMatch,
  { blueSlot, players }: ConfirmRequest,
  entries: readonly TournamentEntry[],
): boolean {
  if (new Set(players.values()).size !== players.size) return false;
  return [...players].every(([position, publicId]) => {
    const player = game.players.find((item) => item.position === position);
    if (!player) return false;
    const entryId = slotOf(player.side, blueSlot) === "a" ? match.teamAId : match.teamBId;
    const entry = entries.find(({ id }) => id === entryId);
    return entry?.players.some((item) => item.publicId === publicId) ?? false;
  });
}

/** El visto bueno del staff: hasta aquí, una partida recibida no cuenta para nada. */
export async function confirmGame(
  { games, listMatches, listEntries, listLiveGames, markReady }: ConfirmDeps,
  tournament: Pick<Tournament, "id" | "status">,
  request: ConfirmRequest,
): Promise<ReceivedGameResult> {
  const [received, matches, entries, live] = await Promise.all([
    games.listGames(tournament.id, ["pending", "confirmed"]),
    listMatches(tournament.id),
    listEntries(),
    listLiveGames(tournament.id),
  ]);
  const game = received.find(({ id }) => id === request.gameId);
  // Otro admin ya la ha confirmado o descartado
  if (game?.status !== "pending") return fail("busy");
  const match = matches.find(({ id }) => id === request.matchId);
  if (!match || !canHoldGames(match)) return fail("not_found");
  if (!arePlayersValid(game, match, request, entries)) return fail("invalid_player");

  const previous = live.get(match.id) ?? [];
  const winner = winnerSlot(game, request.blueSlot);
  const confirmed = received.filter(({ status }) => status === "confirmed");
  const options = placementOptions(match, previous, confirmed, winner);
  const isAdding = request.mode === "add";
  if (isAdding && tournament.status !== "live") return fail("wrong_status");
  if (isAdding && options.add === null) {
    return fail(match.status === "finished" ? "match_closed" : "series_decided");
  }
  // El marcador ha cambiado desde que se pintó la pantalla
  if (options[request.mode] !== request.number) return fail("busy");

  const isSaved = await games.confirm(tournament.id, game.id, {
    matchId: match.id,
    number: request.number,
    blueSlot: request.blueSlot,
    scoreboard: isAdding ? { previous, next: [...previous, winner] } : null,
    players: [...request.players].map(([position, publicId]) => ({ position, publicId })),
  });
  if (!isSaved) return fail("busy");
  // Como al apuntarla a mano: si han jugado, los dos equipos están en la sala
  if (isAdding && previous.length === 0) {
    await markReady(match.id, "a");
    await markReady(match.id, "b");
  }
  return done;
}

export const discardGame = async (
  games: ReceivedGameRepository,
  tournament: Pick<Tournament, "id">,
  gameId: string,
): Promise<ReceivedGameResult> =>
  (await games.discard(tournament.id, gameId)) ? done : fail("busy");

/** Una partida ya revisada vuelve a la bandeja. El marcador no cambia: eso se deshace en la mesa. */
export const releaseGame = async (
  games: ReceivedGameRepository,
  tournament: Pick<Tournament, "id">,
  gameId: string,
): Promise<ReceivedGameResult> =>
  (await games.release(tournament.id, gameId)) ? done : fail("busy");

/** La página con las estadísticas de las partidas confirmadas. */
export async function withStats<T extends TournamentPage>(
  games: Pick<ReceivedGameRepository, "listGames">,
  page: T,
): Promise<T> {
  const { tournament, matches, entries } = page;
  if (tournament.status !== "live" && tournament.status !== "finished") return page;
  const confirmed = await games.listGames(tournament.id, ["confirmed"]);
  return { ...page, stats: tournamentStats(confirmed, matches, entries) };
}
