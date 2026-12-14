import {
  toPredictionSeries,
  type PredictionSeries,
  type SlotSource,
} from "@/domain/brackets/bracket-path";
import type { BracketFormat } from "@/domain/brackets/series";
import type { Playlist } from "@/domain/players/rl-profile";
import { tournamentChampion, type TournamentMatch } from "./tournament-bracket";

export interface PredictionTeam {
  id: string;
  seed: number;
  /** Rangos declarados por los titulares; vacío si ninguno lo ha hecho. */
  ranks: string[];
}

export interface PlayedMatch {
  round: number;
  teamAId: string;
  teamBId: string;
  scoreA: number;
  scoreB: number;
}

export interface BracketPredictionRequest {
  mode: Playlist;
  format: BracketFormat;
  teams: readonly PredictionTeam[];
  /** En orden de juego: cada partido solo depende de los anteriores. */
  series: readonly PredictionSeries[];
  /** Resultados del suizo, si el cuadro son sus playoffs. */
  results: readonly PlayedMatch[];
}

/** Puerto: predice el ganador de cada partido del cuadro (id del partido → id del equipo). */
export interface BracketPredictor {
  predict(request: BracketPredictionRequest): Promise<Map<string, string>>;
}

/** La segunda final no se predice: solo existe según cómo acabe la primera. */
const predictable = (matches: readonly TournamentMatch[]) =>
  matches.filter(
    (match) => match.side !== "swiss" && !(match.side === "final" && match.round === 2),
  );

/** Hay cuadro, sin predicción y sin ningún resultado. */
export function canPredictBracket(matches: readonly TournamentMatch[]): boolean {
  const bracket = predictable(matches);
  return (
    bracket.length > 0 &&
    bracket.every((match) => match.aiWinnerId === null && match.scoreA === null)
  );
}

export const bracketToPredict = (matches: readonly TournamentMatch[]): PredictionSeries[] =>
  toPredictionSeries(predictable(matches));

/**
 * Sigue la predicción partido a partido: cada ganador tiene que ser uno de los dos equipos que
 * ella misma lleva hasta ahí, y no puede faltar ni sobrar ninguno.
 */
export function isCoherentPrediction(
  series: readonly PredictionSeries[],
  picks: ReadonlyMap<string, string>,
): boolean {
  const outcomes = new Map<string, { winner: string; loser: string }>();
  const teamOf = (slot: { teamId: string } | SlotSource) =>
    "teamId" in slot ? slot.teamId : outcomes.get(slot.seriesId)![slot.outcome];

  for (const { id, slots } of series) {
    const teams = [teamOf(slots.a), teamOf(slots.b)] as const;
    const winner = picks.get(id);
    if (winner !== teams[0] && winner !== teams[1]) return false;
    outcomes.set(id, { winner, loser: winner === teams[0] ? teams[1] : teams[0] });
  }
  return picks.size === series.length;
}

export interface BracketForecast {
  championId: string;
  hits: number;
  /** Partidos previstos que ya tienen ganador. */
  decided: number;
}

/** Cómo va la predicción guardada; null si no hay. */
export function bracketForecast(matches: readonly TournamentMatch[]): BracketForecast | null {
  const predicted = predictable(matches).filter((match) => match.aiWinnerId !== null);
  const championId = predicted.find((match) => match.side === "final")?.aiWinnerId;
  if (!championId) return null;
  // Con segunda final, la final la gana quien se lleva el torneo
  const winnerOf = (match: TournamentMatch) =>
    match.side === "final" ? tournamentChampion(matches) : match.winnerId;
  const decided = predicted.filter((match) => winnerOf(match) !== null);
  return {
    championId,
    hits: decided.filter((match) => winnerOf(match) === match.aiWinnerId).length,
    decided: decided.length,
  };
}
