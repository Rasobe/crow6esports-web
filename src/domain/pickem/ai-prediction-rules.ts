import type { AiPrediction } from "./ai-prediction";
import type {
  PlayedSeries,
  PredictionSeries,
  RawAiGroupPick,
  RawAiPick,
  SlotSource,
} from "./ai-predictor";
import type { EventStatus } from "./pickem-event";
import { isSeriesLocked, winsNeeded, type PickemSeries, type SeriesSlot } from "./pickem-series";
import {
  isStageLocked,
  isValidGroupPick,
  type AiGroupPick,
  type PickemGroup,
  type PickemStage,
} from "./pickem-stage";

export const REASON_MAX = 280;

/**
 * La predicción se puede generar y regenerar hasta que empieza el evento. En cuanto una serie
 * está en juego, jugada o ha pasado su hora de inicio (aunque aún no tenga resultado) queda
 * fija: la IA busca en la web y podría "acertar" a toro pasado.
 */
export function canGenerateAiPredictions(
  status: EventStatus,
  series: readonly Pick<PickemSeries, "status" | "startsAt">[],
  now: Date,
): boolean {
  return (
    (status === "draft" || status === "open") &&
    series.length > 0 &&
    series.every(
      (item) =>
        item.status === "pending" && (!item.startsAt || Date.parse(item.startsAt) > now.getTime()),
    )
  );
}

/**
 * Con el torneo en marcha, la IA actualiza las series que aún se pueden predecir y ya tienen
 * los dos equipos reales: las mismas que puede predecir cualquier jugador.
 */
export function refreshableSeries(
  status: EventStatus,
  series: readonly PickemSeries[],
  now: Date,
): PickemSeries[] {
  if (status !== "open" && status !== "live") return [];
  return series.filter(
    (item) => item.teamAId !== null && item.teamBId !== null && !isSeriesLocked(item, now),
  );
}

/** Series con los dos equipos decididos, sin depender de otras. */
export function toKnownPredictionSeries(series: readonly PickemSeries[]): PredictionSeries[] {
  return series.map((item) => ({
    id: item.id,
    side: item.side,
    round: item.round,
    bestOf: item.bestOf,
    slots: { a: { teamId: item.teamAId! }, b: { teamId: item.teamBId! } },
  }));
}

/** Las series ya jugadas, en el orden del calendario, para dar contexto a la IA. */
export function playedSeries(series: readonly PickemSeries[]): PlayedSeries[] {
  return series
    .filter(
      (item) =>
        item.status === "finished" &&
        item.teamAId !== null &&
        item.teamBId !== null &&
        item.scoreA !== null &&
        item.scoreB !== null,
    )
    .sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? ""))
    .map((item) => ({
      side: item.side,
      round: item.round,
      teamAId: item.teamAId!,
      teamBId: item.teamBId!,
      scoreA: item.scoreA!,
      scoreB: item.scoreB!,
    }));
}

/** El cuadro en orden de juego y, para cada hueco vacío, la serie de la que sale su equipo. */
export function toPredictionSeries(series: readonly PickemSeries[]): PredictionSeries[] {
  const feeders = new Map<string, SlotSource>();
  for (const item of series) {
    if (item.winnerTo)
      feeders.set(`${item.winnerTo.seriesId}:${item.winnerTo.slot}`, {
        seriesId: item.id,
        outcome: "winner",
      });
    if (item.loserTo)
      feeders.set(`${item.loserTo.seriesId}:${item.loserTo.slot}`, {
        seriesId: item.id,
        outcome: "loser",
      });
  }

  const slotOf = (item: PickemSeries, slot: SeriesSlot) => {
    const teamId = slot === "a" ? item.teamAId : item.teamBId;
    return teamId ? { teamId } : feeders.get(`${item.id}:${slot}`)!;
  };

  const byId = new Map(series.map((item) => [item.id, item]));
  const ordered: PredictionSeries[] = [];
  const visited = new Set<string>();
  const visit = (item: PickemSeries) => {
    if (visited.has(item.id)) return;
    visited.add(item.id);
    const slots = { a: slotOf(item, "a"), b: slotOf(item, "b") };
    for (const source of Object.values(slots)) {
      if ("seriesId" in source) visit(byId.get(source.seriesId)!);
    }
    ordered.push({ id: item.id, side: item.side, round: item.round, bestOf: item.bestOf, slots });
  };

  // Primero por lado y ronda, para que el orden se parezca al del calendario real; el suizo
  // siempre se juega antes que el cuadro
  const sideOrder = { swiss: -1, upper: 0, lower: 1, final: 2 } as const;
  [...series]
    .sort(
      (a, b) =>
        sideOrder[a.side] - sideOrder[b.side] || a.round - b.round || a.position - b.position,
    )
    .forEach(visit);
  return ordered;
}

export type PickResolution =
  | { ok: true; predictions: AiPrediction[] }
  | { ok: false; error: "missing_pick" | "impossible_winner" | "invalid_score"; seriesId: string };

/**
 * Comprueba la respuesta de la IA serie a serie siguiendo sus propias predicciones: cada
 * ganador tiene que ser uno de los dos equipos que la IA lleva a esa serie y el marcador,
 * uno posible para el formato. Devuelve las predicciones con el marcador orientado a A y B.
 */
export function resolveAiPicks(
  series: readonly PredictionSeries[],
  picks: readonly RawAiPick[],
): PickResolution {
  const pickBySeries = new Map(picks.map((pick) => [pick.seriesId, pick]));
  const outcomes = new Map<string, { winner: string; loser: string }>();
  const predictions: AiPrediction[] = [];

  for (const item of series) {
    const pick = pickBySeries.get(item.id);
    if (!pick) return { ok: false, error: "missing_pick", seriesId: item.id };

    const teamIn = (slot: SeriesSlot) => {
      const source = item.slots[slot];
      if ("teamId" in source) return source.teamId;
      const fed = outcomes.get(source.seriesId);
      return source.outcome === "winner" ? fed?.winner : fed?.loser;
    };
    const teamA = teamIn("a");
    const teamB = teamIn("b");
    if (pick.winnerId !== teamA && pick.winnerId !== teamB) {
      return { ok: false, error: "impossible_winner", seriesId: item.id };
    }

    const need = winsNeeded(item.bestOf);
    const validScore =
      Number.isInteger(pick.winnerMaps) &&
      Number.isInteger(pick.loserMaps) &&
      pick.winnerMaps === need &&
      pick.loserMaps >= 0 &&
      pick.loserMaps < need;
    if (!validScore) return { ok: false, error: "invalid_score", seriesId: item.id };

    const aWins = pick.winnerId === teamA;
    outcomes.set(item.id, { winner: pick.winnerId, loser: (aWins ? teamB : teamA)! });
    predictions.push({
      seriesId: item.id,
      winnerId: pick.winnerId,
      scoreA: aWins ? pick.winnerMaps : pick.loserMaps,
      scoreB: aWins ? pick.loserMaps : pick.winnerMaps,
      confidence: Math.min(100, Math.max(0, Math.round(pick.confidence))),
      reason: {
        es: pick.reasonEs.trim().slice(0, REASON_MAX),
        en: pick.reasonEn.trim().slice(0, REASON_MAX),
      },
    });
  }
  return { ok: true, predictions };
}

export type GroupPickResolution =
  | { ok: true; picks: Omit<AiGroupPick, "points">[] }
  | { ok: false; error: "missing_group" | "invalid_order"; groupId: string };

/** Cada grupo necesita un orden con exactamente sus equipos; si falta uno, no se guarda nada. */
export function resolveAiGroupPicks(
  groups: readonly Pick<PickemGroup, "id" | "teamIds">[],
  picks: readonly RawAiGroupPick[],
): GroupPickResolution {
  const pickByGroup = new Map(picks.map((pick) => [pick.groupId, pick]));
  const resolved: Omit<AiGroupPick, "points">[] = [];
  for (const group of groups) {
    const pick = pickByGroup.get(group.id);
    if (!pick) return { ok: false, error: "missing_group", groupId: group.id };
    if (!isValidGroupPick(pick, group)) {
      return { ok: false, error: "invalid_order", groupId: group.id };
    }
    resolved.push({
      groupId: group.id,
      order: pick.order,
      reason: {
        es: pick.reasonEs.trim().slice(0, REASON_MAX),
        en: pick.reasonEn.trim().slice(0, REASON_MAX),
      },
    });
  }
  return { ok: true, picks: resolved };
}

/**
 * Como en el cuadro: la IA puede ordenar los grupos hasta que empieza la fase, y nunca con un
 * grupo ya terminado (buscaría el resultado en la web).
 */
export function canGenerateAiGroupPredictions(
  status: EventStatus,
  stage: Pick<PickemStage, "startsAt">,
  groups: readonly Pick<PickemGroup, "standings">[],
  now: Date,
): boolean {
  return (
    (status === "draft" || status === "open") &&
    groups.length > 0 &&
    !isStageLocked(stage, now) &&
    groups.every((group) => group.standings === null)
  );
}
