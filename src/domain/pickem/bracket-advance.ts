import { isValidScore, type PickemSeries, type SeriesScore, type SlotRef } from "./pickem-series";

export type ResultError = "not_found" | "teams_missing" | "invalid_score" | "downstream_started";

export type ResultOutcome =
  { ok: true; changed: PickemSeries[] } | { ok: false; error: ResultError };

const slotKey = (slot: SlotRef["slot"]) => (slot === "a" ? "teamAId" : "teamBId");

/**
 * Cierra una serie con su marcador y coloca al ganador y al perdedor en las series siguientes.
 * Se puede corregir un resultado mientras las series a las que llegó no hayan empezado.
 */
export function applySeriesResult(
  allSeries: readonly PickemSeries[],
  seriesId: string,
  score: SeriesScore,
): ResultOutcome {
  const byId = new Map(allSeries.map((series) => [series.id, series]));
  const series = byId.get(seriesId);
  if (!series) return { ok: false, error: "not_found" };
  if (!series.teamAId || !series.teamBId) return { ok: false, error: "teams_missing" };
  if (!isValidScore(series.bestOf, score)) return { ok: false, error: "invalid_score" };

  const aWins = score.scoreA > score.scoreB;
  const winnerId = aWins ? series.teamAId : series.teamBId;
  const loserId = aWins ? series.teamBId : series.teamAId;

  const placements = [
    { ref: series.winnerTo, teamId: winnerId },
    { ref: series.loserTo, teamId: loserId },
  ].filter((placement): placement is { ref: SlotRef; teamId: string } => placement.ref !== null);

  const moved: PickemSeries[] = [];
  for (const { ref, teamId } of placements) {
    const target = byId.get(ref.seriesId);
    if (!target) return { ok: false, error: "not_found" };
    if (target[slotKey(ref.slot)] === teamId) continue;
    if (target.status !== "pending") return { ok: false, error: "downstream_started" };
    moved.push({ ...target, [slotKey(ref.slot)]: teamId });
  }

  const closed: PickemSeries = {
    ...series,
    scoreA: score.scoreA,
    scoreB: score.scoreB,
    winnerId,
    status: "finished",
  };
  return { ok: true, changed: [closed, ...moved] };
}
