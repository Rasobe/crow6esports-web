import {
  canGenerateAiPredictions,
  resolveAiPicks,
  toPredictionSeries,
} from "@/domain/pickem/ai-prediction-rules";
import type { AiPredictor } from "@/domain/pickem/ai-predictor";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";

export type AiGeneration =
  { ok: true; count: number } | { ok: false; error: "ai_locked" | "ai_failed" | "ai_invalid" };

/**
 * Pide a la IA el cuadro entero y, si su respuesta es coherente con el cuadro, sustituye la
 * predicción anterior. Solo hasta que empieza el evento; después queda fija.
 */
export async function generateAiPredictions(
  repository: PickemRepository,
  predictor: AiPredictor,
  event: PickemEvent,
  clock: () => Date = () => new Date(),
): Promise<AiGeneration> {
  const [teams, series] = await Promise.all([
    repository.listTeams(event.id),
    repository.listSeries(event.id),
  ]);
  const isOpen = () => canGenerateAiPredictions(event.status, series, clock());
  if (!isOpen()) return { ok: false, error: "ai_locked" };

  const ordered = toPredictionSeries(series);
  let picks;
  try {
    picks = await predictor.predict({
      eventName: event.name,
      format: event.format,
      teams: teams.map(({ id, name, region, seed, players }) => ({
        id,
        name,
        region,
        seed,
        players,
      })),
      series: ordered,
    });
  } catch (error) {
    console.error("The AI prediction failed", error);
    return { ok: false, error: "ai_failed" };
  }

  const resolution = resolveAiPicks(ordered, picks);
  if (!resolution.ok) {
    console.error("The AI prediction is not coherent with the bracket", resolution);
    return { ok: false, error: "ai_invalid" };
  }

  // La IA tarda minutos: la primera serie puede haber empezado mientras tanto
  if (!isOpen()) return { ok: false, error: "ai_locked" };

  await repository.replaceAiPredictions(event.id, resolution.predictions);
  return { ok: true, count: resolution.predictions.length };
}
