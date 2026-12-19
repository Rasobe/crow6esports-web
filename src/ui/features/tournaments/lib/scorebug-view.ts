import type { BroadcastSnapshot } from "@/application/tournaments/broadcast";
import { winsNeeded, type BestOf, type SeriesSlot } from "@/domain/brackets/series";
import { displayScore } from "@/domain/tournaments/broadcast";
import type { PublicEntry } from "@/domain/tournaments/entry";
import { numberMatches } from "@/domain/tournaments/match-number";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Translate } from "@/ui/i18n";
import { matchRoundTitle } from "./bracket-view";

export type ScorebugPhase = "upcoming" | "live" | "final";
export type ScreenSide = "left" | "right";

export interface ScorebugTeam {
  name: string;
  tag: string | null;
  logoUrl: string | null;
  score: number;
  /** Ha ganado la serie. */
  isWinner: boolean;
}

export interface ScorebugView {
  matchId: string;
  number: number;
  round: string;
  bestOf: BestOf;
  winsNeeded: number;
  phase: ScorebugPhase;
  left: ScorebugTeam;
  right: ScorebugTeam;
  /** Quién ganó cada partida, ya en el lado de la pantalla. */
  games: ScreenSide[];
}

interface ScorebugSource {
  entries: readonly PublicEntry[];
  matches: readonly TournamentMatch[];
}

function phaseOf(match: TournamentMatch, games: readonly SeriesSlot[]): ScorebugPhase {
  if (match.status === "finished") return "final";
  return games.length > 0 ? "live" : "upcoming";
}

/**
 * La serie tal como sale en pantalla, con los lados ya cambiados si hace falta. Null si no existe
 * o aún no tiene sus dos equipos.
 */
export function scorebugView(
  { entries, matches }: ScorebugSource,
  matchId: string | null,
  { state, liveGames }: BroadcastSnapshot,
  t: Translate,
): ScorebugView | null {
  const match = matches.find((item) => item.id === matchId);
  const entryA = entries.find((entry) => entry.id === match?.teamAId);
  const entryB = entries.find((entry) => entry.id === match?.teamBId);
  if (!match || !entryA || !entryB) return null;
  const games = liveGames.get(match.id) ?? [];
  const { scoreA, scoreB } = displayScore(match, games);
  const team = (entry: PublicEntry, score: number): ScorebugTeam => ({
    name: entry.name,
    tag: entry.tag,
    logoUrl: entry.logoUrl,
    score,
    isWinner: match.winnerId === entry.id,
  });
  const a = team(entryA, scoreA);
  const b = team(entryB, scoreB);
  const isSwapped = state.matchId === match.id && state.isSwapped;
  const screenSide = (slot: SeriesSlot): ScreenSide =>
    (slot === "a") !== isSwapped ? "left" : "right";
  return {
    matchId: match.id,
    number: numberMatches(matches).get(match.id) ?? 0,
    round: matchRoundTitle(match, matches, t),
    bestOf: match.bestOf,
    winsNeeded: winsNeeded(match.bestOf),
    phase: phaseOf(match, games),
    left: isSwapped ? b : a,
    right: isSwapped ? a : b,
    games: games.map(screenSide),
  };
}

/** Las marcas de partidas ganadas de un lado: tantas como victorias hacen falta. */
export const winPips = (view: Pick<ScorebugView, "winsNeeded">, score: number): boolean[] =>
  Array.from({ length: view.winsNeeded }, (_, index) => index < score);
