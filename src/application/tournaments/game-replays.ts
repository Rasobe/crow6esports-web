import type { SeriesSlot } from "@/domain/brackets/series";
import type { LiveGames } from "@/domain/tournaments/broadcast";
import {
  confirmedAccounts,
  matchAs,
  type GameMatch,
  type KnownAccounts,
} from "@/domain/tournaments/game-matching";
import { isPlayable } from "@/domain/tournaments/match-check-in";
import { canAddReplay } from "@/domain/tournaments/match-replay";
import type { GameScore } from "@/domain/tournaments/match-report";
import {
  compareWithKnown,
  isFromMatch,
  type ReceivedGame,
  type SubmittedGame,
} from "@/domain/tournaments/received-game";
import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import type { ReplayGame } from "@/domain/tournaments/replay-header";
import { gamesPlayed, replayNumber } from "@/domain/tournaments/replay-placement";
import { provesResult } from "@/domain/tournaments/replay-proof";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { isReplayWindowOver } from "@/domain/tournaments/tournament-badges";
import type { MyEntry } from "@/domain/tournaments/tournament.repository";
import { matchSeats } from "./match-desk";
import type { TournamentMatchPage } from "./tournaments";

export const REPLAYS_AT_ONCE = 10;
/** Por serie, para que nadie llene de ruido la bandeja del staff. */
const PENDING_MAX = 10;
/** Margen antes de la hora del torneo: los relojes de los PC no son exactos. */
const EARLY_MS = 12 * 60 * 60 * 1000;

type SeriesPage = Pick<TournamentMatchPage, "tournament" | "match" | "entries">;
type Games = Pick<
  ReceivedGameRepository,
  "listGames" | "listTrackerAccounts" | "submitReplay" | "confirm"
>;

/** Cuántas partidas de la serie tienen ya sus datos. */
export interface SeriesCoverage {
  played: number;
  counted: number;
  /** Subidas que tiene que mirar el staff. */
  inReview: number;
}

/** Null si la serie no puede tener repeticiones. */
export async function getSeriesCoverage(
  games: Pick<ReceivedGameRepository, "listGames">,
  { tournament, match }: Pick<SeriesPage, "tournament" | "match">,
): Promise<SeriesCoverage | null> {
  if (!canAddReplay(match)) return null;
  const all = await games.listGames(tournament.id, ["pending", "confirmed"]);
  return {
    played: gamesPlayed(match),
    counted: all.filter(({ placement }) => placement?.matchId === match.id).length,
    inReview: pendingOf(all, match.id).length,
  };
}

const pendingOf = (games: readonly ReceivedGame[], matchId: string) =>
  games.filter(
    ({ status, uploadedBy, onAirMatchId }) =>
      status === "pending" && uploadedBy !== null && onAirMatchId === matchId,
  );

/** Qué ha pasado con cada repetición. */
export interface ReplayCounts {
  /** Suman a las estadísticas. */
  saved: number;
  /** Ya estaban, del directo o de otra repetición. */
  known: number;
  /** Las tiene que mirar el staff. */
  review: number;
  /** No son de esta serie. */
  rejected: number;
}

export type AddReplaysResult =
  | { ok: true; counts: ReplayCounts }
  | { ok: false; error: "not_in_match" | "replay_closed" | "replay_late" };

interface AddReplaysDeps {
  games: Games;
  listLiveGames: (tournamentId: string) => Promise<ReadonlyMap<string, LiveGames>>;
}

type Placement = { number: number | null; as: GameMatch & { found: number } };

/** El equipo azul que mejor cuadra: primero que haya una partida así y luego por los jugadores. */
function placeReplay(
  game: SubmittedGame,
  { match, entries }: Pick<SeriesPage, "match" | "entries">,
  liveGames: LiveGames,
  confirmed: readonly ReceivedGame[],
  accounts: KnownAccounts,
): Placement {
  const [best] = (["a", "b"] as const satisfies readonly SeriesSlot[])
    .map((blueSlot) => ({
      number: replayNumber(match, liveGames, confirmed, game, blueSlot),
      as: matchAs(game, match, blueSlot, { entries, accounts }),
    }))
    .toSorted(
      (one, other) =>
        other.as.found - one.as.found ||
        Number(one.number === null) - Number(other.number === null),
    );
  return best!;
}

const knownPlayers = ({ players }: GameMatch) =>
  [...players].map(([position, publicId]) => ({ position, publicId }));

/** Null si algo ha cambiado mientras se miraba: hay que volver a decidir. */
async function tryReplay(
  { games, listLiveGames }: AddReplaysDeps,
  page: SeriesPage,
  entryId: string,
  { startedAt, ...game }: ReplayGame,
): Promise<keyof ReplayCounts | null> {
  const { tournament, match } = page;
  if (startedAt && Date.parse(startedAt) < Date.parse(tournament.startsAt) - EARLY_MS) {
    return "rejected";
  }
  const [all, live, trackers] = await Promise.all([
    games.listGames(tournament.id, ["pending", "confirmed", "discarded"]),
    listLiveGames(tournament.id),
    games.listTrackerAccounts(tournament.id),
  ]);
  const confirmed = all.filter(({ status }) => status === "confirmed");
  const accounts = { confirmed: confirmedAccounts(confirmed), trackers };
  const place = (item: SubmittedGame) =>
    placeReplay(item, page, live.get(match.id) ?? [], confirmed, accounts);

  const compared = all.map((item) => ({
    item,
    result: compareWithKnown(item, { ...game, startedAt }, match.id),
  }));
  const same = compared.find(({ result }) => result === "same")?.item;
  const isDoubtful = compared.some(({ result }) => result === "maybe");
  if (same) {
    if (same.status !== "pending") return "known";
    // Ya había llegado, sin confirmar: ahora se sabe de qué serie es
    const { number, as } = place({ ...same, guid: "" });
    if (number === null || !as.isSure) return "review";
    const isSaved = await games.confirm(tournament.id, same.id, {
      matchId: match.id,
      number,
      blueSlot: as.blueSlot,
      scoreboard: null,
      players: knownPlayers(as),
    });
    return isSaved ? "saved" : null;
  }

  const { number, as } = place(game);
  if (number === null && as.found === 0) return "rejected";
  const isClear = number !== null && as.isSure && startedAt !== null && !isDoubtful;
  if (!isClear && pendingOf(all, match.id).length >= PENDING_MAX) return "rejected";
  const outcome = await games.submitReplay(tournament.id, {
    game,
    playedAt: startedAt,
    matchId: match.id,
    entryId,
    confirmation: isClear ? { number, blueSlot: as.blueSlot, players: knownPlayers(as) } : null,
    seen: all.filter((item) => isFromMatch(item, match.id)).length,
  });
  switch (outcome) {
    case "confirmed":
      return "saved";
    case "pending":
      return "review";
    case "duplicate":
      return "known";
    case "full":
      return "rejected";
    case "stale":
      return null;
  }
}

/** Cada intento perdido es una partida que ha entrado por otro lado: no puede haber muchos. */
const ATTEMPTS = 20;

async function addReplay(...args: Parameters<typeof tryReplay>): Promise<keyof ReplayCounts> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const outcome = await tryReplay(...args);
    if (outcome) return outcome;
  }
  throw new Error("The games of the series kept changing");
}

async function saveReplays(
  deps: AddReplaysDeps,
  page: SeriesPage,
  entryId: string,
  replays: readonly ReplayGame[],
): Promise<ReplayCounts> {
  const counts: ReplayCounts = { saved: 0, known: 0, review: 0, rejected: 0 };
  // De una en una y en orden: cada una depende de las que ya están
  const inOrder = replays.toSorted((a, b) => (a.startedAt ?? "").localeCompare(b.startedAt ?? ""));
  for (const replay of inOrder) counts[await addReplay(deps, page, entryId, replay)]++;
  return counts;
}

/** Si las repeticiones que manda un equipo con su resultado lo demuestran. */
export async function areReplaysProof(
  games: Pick<ReceivedGameRepository, "listGames" | "listTrackerAccounts">,
  { tournament, match, entries }: SeriesPage,
  result: readonly GameScore[],
  replays: readonly ReplayGame[],
  now: Date,
): Promise<boolean> {
  if (replays.length === 0) return false;
  const [confirmed, trackers] = await Promise.all([
    games.listGames(tournament.id, ["confirmed"]),
    games.listTrackerAccounts(tournament.id),
  ]);
  const accounts = { confirmed: confirmedAccounts(confirmed), trackers };
  return provesResult(replays, result, { match, entries, accounts, now });
}

/**
 * Las repeticiones que un equipo manda con su resultado. Con la serie cerrada cuentan como las demás;
 * si aún falta el rival, esperan sin contar hasta que se cierre (`confirmWaitingReplays`).
 */
export async function addReportReplays(
  deps: AddReplaysDeps,
  page: SeriesPage,
  entryId: string,
  replays: readonly ReplayGame[],
): Promise<void> {
  const isOpen = isPlayable(page.match);
  if (!isOpen && !canAddReplay(page.match)) return;
  await saveReplays(deps, page, entryId, replays);
}

export interface SettledPage extends Pick<TournamentMatchPage, "tournament" | "entries"> {
  matches: readonly TournamentMatch[];
}

/**
 * Al cerrarse una serie, cuentan las repeticiones que llegaron con el resultado y cuadran con él. Las
 * demás se quedan para el staff.
 */
export async function confirmWaitingReplays(
  { games, listLiveGames }: AddReplaysDeps,
  before: Pick<SettledPage, "matches">,
  { tournament, matches, entries }: SettledPage,
): Promise<void> {
  const open = new Set(before.matches.filter(isPlayable).map(({ id }) => id));
  const settled = matches.filter((match) => open.has(match.id) && canAddReplay(match));
  if (settled.length === 0) return;
  const [all, trackers] = await Promise.all([
    games.listGames(tournament.id, ["pending", "confirmed"]),
    games.listTrackerAccounts(tournament.id),
  ]);
  const waiting = settled.flatMap((match) =>
    pendingOf(all, match.id).map((game) => ({ match, game })),
  );
  if (waiting.length === 0) return;
  const live = await listLiveGames(tournament.id);
  for (const { match, game } of waiting) {
    // Cada una ocupa su sitio: la siguiente se mira con esa ya confirmada
    const confirmed = (await games.listGames(tournament.id, ["confirmed"])).filter(
      ({ id }) => id !== game.id,
    );
    const replay = { ...game, startedAt: game.playedAt };
    const isRepeated = confirmed.some(
      (item) => compareWithKnown(item, replay, match.id) !== "different",
    );
    if (isRepeated || !game.playedAt) continue;
    const accounts = { confirmed: confirmedAccounts(confirmed), trackers };
    const liveGames = live.get(match.id) ?? [];
    const { number, as } = placeReplay(
      { ...game, guid: "" },
      { match, entries },
      liveGames,
      confirmed,
      accounts,
    );
    if (number === null || !as.isSure) continue;
    await games.confirm(tournament.id, game.id, {
      matchId: match.id,
      number,
      blueSlot: as.blueSlot,
      scoreboard: null,
      players: knownPlayers(as),
    });
  }
}

/**
 * Las repeticiones que sube un jugador de la serie. Las que cuadran con el resultado y con los
 * jugadores cuentan ya en las estadísticas; las dudosas las mira el staff. El resultado no cambia
 * nunca. Quién es sale de su sesión.
 */
export async function addGameReplays(
  deps: AddReplaysDeps,
  page: SeriesPage,
  mine: readonly MyEntry[],
  replays: readonly ReplayGame[],
  now: Date,
): Promise<AddReplaysResult> {
  const [seat] = matchSeats(page.match, mine);
  if (!seat) return { ok: false, error: "not_in_match" };
  if (!canAddReplay(page.match) || page.tournament.dataPurgedAt) {
    return { ok: false, error: "replay_closed" };
  }
  // El MVP y los demás premios ya están dados: una más los cambiaría
  if (isReplayWindowOver(page.tournament, now)) return { ok: false, error: "replay_late" };
  return { ok: true, counts: await saveReplays(deps, page, seat.entry.id, replays) };
}
