import {
  canGenerateAiPredictions,
  playedSeries,
  refreshableSeries,
  resolveAiPicks,
  toKnownPredictionSeries,
  toPredictionSeries,
} from "@/domain/pickem/ai-prediction-rules";
import type { AiPredictor, PredictionRequest } from "@/domain/pickem/ai-predictor";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";

export type AiGeneration =
  { ok: true; count: number } | { ok: false; error: "ai_locked" | "ai_failed" | "ai_invalid" };

const requestFor = (
  event: PickemEvent,
  teams: readonly PickemTeam[],
  series: PredictionRequest["series"],
  results?: PredictionRequest["results"],
): PredictionRequest => ({
  eventName: event.name,
  format: event.format,
  teams: teams.map(({ id, name, region, seed, players }) => ({ id, name, region, seed, players })),
  series,
  ...(results ? { results } : {}),
});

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
    picks = await predictor.predict(requestFor(event, teams, ordered));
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

export type AiRefresh =
  | { ok: true; count: number }
  | { ok: false; error: "ai_nothing_open" | "ai_failed" | "ai_invalid" };

/**
 * Con el torneo en marcha, la IA vuelve a predecir las series abiertas que ya tienen los dos
 * equipos reales, sabiendo lo que se ha jugado. Cada predicción se cierra a la hora de su serie,
 * como la de cualquier jugador; las series cerradas conservan la suya.
 */
export async function refreshAiPredictions(
  repository: PickemRepository,
  predictor: AiPredictor,
  event: PickemEvent,
  clock: () => Date = () => new Date(),
  /** Solo estas series (las automáticas piden solo las que la IA tiene desfasadas). */
  onlySeriesIds?: ReadonlySet<string>,
): Promise<AiRefresh> {
  const [teams, series] = await Promise.all([
    repository.listTeams(event.id),
    repository.listSeries(event.id),
  ]);
  const open = refreshableSeries(event.status, series, clock()).filter(
    (item) => !onlySeriesIds || onlySeriesIds.has(item.id),
  );
  if (open.length === 0) return { ok: false, error: "ai_nothing_open" };

  const known = toKnownPredictionSeries(open);
  let picks;
  try {
    picks = await predictor.predict(requestFor(event, teams, known, playedSeries(series)));
  } catch (error) {
    console.error("The AI refresh failed", error);
    return { ok: false, error: "ai_failed" };
  }

  const resolution = resolveAiPicks(known, picks);
  if (!resolution.ok) {
    console.error("The AI refresh is not coherent with the bracket", resolution);
    return { ok: false, error: "ai_invalid" };
  }

  // La IA tarda minutos: solo se guardan las series que siguen abiertas al terminar
  const stillOpen = new Set(
    refreshableSeries(event.status, await repository.listSeries(event.id), clock()).map(
      (item) => item.id,
    ),
  );
  const fresh = resolution.predictions.filter((pick) => stillOpen.has(pick.seriesId));
  await repository.upsertAiPredictions(fresh);
  return { ok: true, count: fresh.length };
}
