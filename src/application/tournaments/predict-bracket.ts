import {
  bracketToPredict,
  canPredictBracket,
  isCoherentPrediction,
  type BracketPredictor,
} from "@/domain/tournaments/bracket-prediction";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { Tournament } from "@/domain/tournaments/tournament";

export type BracketPredictionResult =
  { ok: true } | { ok: false; error: "ai_locked" | "ai_failed" | "ai_invalid" };

/** Pide a la IA el cuadro entero y lo congela: solo hay una predicción por cuadro. */
export async function predictBracket(
  repository: TournamentAdminRepository,
  predictor: BracketPredictor,
  tournament: Tournament,
): Promise<BracketPredictionResult> {
  const [entries, matches] = await Promise.all([
    repository.listEntries(tournament),
    repository.listMatches(tournament.id),
  ]);
  if (!canPredictBracket(matches)) return { ok: false, error: "ai_locked" };

  const series = bracketToPredict(matches);
  const playing = new Set(
    series.flatMap(({ slots }) =>
      [slots.a, slots.b].flatMap((slot) => ("teamId" in slot ? slot.teamId : [])),
    ),
  );
  try {
    const picks = await predictor.predict({
      mode: tournament.mode,
      format: matches.some((match) => match.side === "lower") ? "double_elim" : "single_elim",
      teams: entries
        .filter((entry) => playing.has(entry.id))
        .map((entry) => ({
          id: entry.id,
          seed: entry.seed ?? entries.length,
          ranks: entry.players.flatMap(({ isStarter, rank }) => (isStarter && rank ? rank : [])),
        }))
        .sort((a, b) => a.seed - b.seed),
      series,
      results: matches.flatMap(({ side, round, teamAId, teamBId, scoreA, scoreB }) =>
        side === "swiss" &&
        teamAId &&
        teamBId &&
        playing.has(teamAId) &&
        playing.has(teamBId) &&
        scoreA !== null &&
        scoreB !== null
          ? { round, teamAId, teamBId, scoreA, scoreB }
          : [],
      ),
    });
    if (!isCoherentPrediction(series, picks)) return { ok: false, error: "ai_invalid" };
    const saved = await repository.saveAiPicks(tournament.id, picks);
    return saved ? { ok: true } : { ok: false, error: "ai_locked" };
  } catch (error) {
    console.error("The AI bracket prediction failed", error);
    return { ok: false, error: "ai_failed" };
  }
}
