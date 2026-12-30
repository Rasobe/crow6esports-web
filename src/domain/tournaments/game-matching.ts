import type { SeriesSlot } from "@/domain/brackets/series";
import type { EntryPlayer, TournamentEntry } from "./entry";
import {
  GAME_SIDES,
  slotOf,
  type GamePlayer,
  type GameSide,
  type ReceivedGame,
  type SubmittedGame,
} from "./received-game";
import type { TournamentMatch } from "./tournament-bracket";

type Roster = Pick<TournamentEntry, "id" | "name" | "tag" | "players">;

/** Lo que ayuda a saber quién es cada cuenta del juego. */
export interface KnownAccounts {
  /** Cuenta del juego → id público, de las partidas ya confirmadas del torneo. */
  confirmed: ReadonlyMap<string, string>;
  /** Id público → cuenta de RL Tracker (`epic/nick`, en minúsculas). */
  trackers: ReadonlyMap<string, string>;
}

/** Lo que hace falta de un jugador para saber quién es. */
export type LineupPlayer = Pick<GamePlayer, "position" | "side" | "name" | "account">;

/** A qué serie, y con qué equipo de azul, se parece más una partida. */
export interface GameMatch {
  matchId: string;
  blueSlot: SeriesSlot;
  /** Jugador inscrito de cada posición que se ha reconocido. */
  players: ReadonlyMap<number, string>;
  /** Se ha reconocido al menos a la mitad de cada equipo: no hay que revisarla con lupa. */
  isSure: boolean;
}

/** Sin tildes, mayúsculas, espacios ni signos: «xX_Díaz_Xx» y «xxdiazxx» son el mismo. */
export const normalizeName = (name: string): string =>
  name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

/** Con menos letras, un nombre dentro de otro es casualidad. */
const MIN_PARTIAL = 4;

function decodeNick(nick: string): string {
  try {
    return decodeURIComponent(nick);
  } catch {
    return nick;
  }
}

function isTrackerAccount(player: LineupPlayer, tracker: string | undefined): boolean {
  if (!tracker) return false;
  const separator = tracker.indexOf("/");
  const platform = tracker.slice(0, separator);
  const nick = decodeNick(tracker.slice(separator + 1));
  if (platform === "steam") return player.account?.split("|")[1] === nick;
  return normalizeName(nick) !== "" && normalizeName(nick) === normalizeName(player.name);
}

/** Cuánto se parecen: 0 si nada. La cuenta manda sobre el nombre, que cualquiera puede copiar. */
function likeness(
  player: LineupPlayer,
  candidate: { publicId: string; displayName: string },
  accounts: KnownAccounts,
): number {
  const known = player.account ? accounts.confirmed.get(player.account) : undefined;
  if (known) return known === candidate.publicId ? 4 : 0;
  if (isTrackerAccount(player, accounts.trackers.get(candidate.publicId))) return 3;
  const [inGame, onWeb] = [normalizeName(player.name), normalizeName(candidate.displayName)];
  if (!inGame || !onWeb) return 0;
  if (inGame === onWeb) return 2;
  const [short, long] = inGame.length < onWeb.length ? [inGame, onWeb] : [onWeb, inGame];
  return short.length >= MIN_PARTIAL && long.includes(short) ? 1 : 0;
}

/** Quién es cada jugador de un equipo, empezando por los parecidos más claros. */
export function matchPlayers(
  players: readonly LineupPlayer[],
  roster: { players: readonly Pick<EntryPlayer, "publicId" | "displayName">[] },
  accounts: KnownAccounts,
): Map<number, string> {
  const pairs = players
    .flatMap((player) =>
      roster.players.flatMap(({ publicId, displayName }) =>
        publicId
          ? {
              position: player.position,
              publicId,
              score: likeness(player, { publicId, displayName }, accounts),
            }
          : [],
      ),
    )
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);
  const found = new Map<number, string>();
  const taken = new Set<string>();
  for (const { position, publicId } of pairs) {
    if (found.has(position) || taken.has(publicId)) continue;
    found.set(position, publicId);
    taken.add(publicId);
  }
  return found;
}

const isTeamName = (name: string, roster: Roster): boolean => {
  const inGame = normalizeName(name);
  return (
    inGame !== "" && [roster.name, roster.tag ?? ""].some((item) => normalizeName(item) === inGame)
  );
};

export interface MatchingContext {
  matches: readonly TournamentMatch[];
  entries: readonly Roster[];
  accounts: KnownAccounts;
  /** Los equipos salen cambiados de lado en la serie en antena. */
  isSwapped: boolean;
}

/** Los jugadores reconocidos si la partida fuera de esa serie con ese equipo de azul. */
export function matchAs(
  game: Pick<SubmittedGame, "teamNames"> & { players: readonly LineupPlayer[] },
  match: Pick<TournamentMatch, "id" | "teamAId" | "teamBId">,
  blueSlot: SeriesSlot,
  { entries, accounts }: Pick<MatchingContext, "entries" | "accounts">,
): GameMatch & { found: number; teamNames: number } {
  const rosterOf = (side: GameSide) => {
    const id = slotOf(side, blueSlot) === "a" ? match.teamAId : match.teamBId;
    return entries.find((entry) => entry.id === id);
  };
  const sides = GAME_SIDES.map((side) => {
    const roster = rosterOf(side);
    const players = game.players.filter((player) => player.side === side);
    const found = roster ? matchPlayers(players, roster, accounts) : new Map<number, string>();
    return {
      found,
      isSure: found.size > 0 && found.size * 2 >= players.length,
      hasName: roster !== undefined && isTeamName(game.teamNames[side], roster),
    };
  });
  return {
    matchId: match.id,
    blueSlot,
    players: new Map(sides.flatMap(({ found }) => [...found])),
    isSure: sides.every(({ isSure }) => isSure),
    found: sides.reduce((sum, { found }) => sum + found.size, 0),
    teamNames: sides.filter(({ hasName }) => hasName).length,
  };
}

/** El equipo de la serie que va de azul según quién está jugando. Null si no está claro. */
export function blueSlotOf(
  players: readonly LineupPlayer[],
  match: Pick<TournamentMatch, "id" | "teamAId" | "teamBId">,
  context: Pick<MatchingContext, "entries" | "accounts">,
): SeriesSlot | null {
  const game = { players, teamNames: { blue: "", orange: "" } };
  const [a, b] = (["a", "b"] as const).map((slot) => matchAs(game, match, slot, context).found);
  if (a === b) return null;
  return a! > b! ? "a" : "b";
}

/** Con sus dos equipos; una ya cerrada vale para guardar los datos de sus partidas. */
export const canHoldGames = (match: TournamentMatch): boolean =>
  match.teamAId !== null && match.teamBId !== null && !match.isForfeit;

/**
 * La serie que más se parece: primero por sus jugadores y luego por el nombre de los equipos. A
 * igualdad, la que estaba en antena y, si no, una sin cerrar. Null si no se reconoce nada y no había
 * ninguna en antena.
 */
export function guessMatch(
  game: Pick<ReceivedGame, "players" | "teamNames" | "onAirMatchId">,
  context: MatchingContext,
): GameMatch | null {
  const options = context.matches.filter(canHoldGames).flatMap((match) => {
    const isOnAir = match.id === game.onAirMatchId;
    // Sin más pistas, los lados de la mesa de realización
    const usual: SeriesSlot = isOnAir && context.isSwapped ? "b" : "a";
    return (["a", "b"] as const).map((blueSlot) => ({
      ...matchAs(game, match, blueSlot, context),
      rank: Number(isOnAir) * 4 + Number(match.status !== "finished") * 2,
      side: Number(blueSlot === usual),
      isOnAir,
    }));
  });
  const [best] = options.toSorted(
    (one, other) =>
      other.found - one.found ||
      other.teamNames - one.teamNames ||
      other.rank - one.rank ||
      other.side - one.side,
  );
  if (!best || (best.found === 0 && best.teamNames === 0 && !best.isOnAir)) return null;
  const { matchId, blueSlot, players, isSure } = best;
  return { matchId, blueSlot, players, isSure };
}

/** Las cuentas del juego ya reconocidas en las partidas confirmadas. */
export const confirmedAccounts = (games: readonly ReceivedGame[]): Map<string, string> =>
  new Map(
    games.flatMap(({ players }) =>
      players.flatMap(({ account, publicId }): [string, string][] =>
        account && publicId ? [[account, publicId]] : [],
      ),
    ),
  );

/**
 * Las partidas con todos los que ya se conocen: cuando el staff dice una vez de quién es una cuenta,
 * también suman a esa persona las que se guardaron antes sin reconocerla.
 */
export function withKnownPlayers(games: readonly ReceivedGame[]): ReceivedGame[] {
  const accounts = confirmedAccounts(games);
  return games.map((game) => {
    const present = new Set(game.players.map(({ publicId }) => publicId));
    return {
      ...game,
      players: game.players.map((player) => {
        const known = player.account ? accounts.get(player.account) : undefined;
        return player.publicId || !known || present.has(known)
          ? player
          : { ...player, publicId: known };
      }),
    };
  });
}
