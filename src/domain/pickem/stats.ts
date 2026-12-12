import type { CommunitySeries } from "./community";
import { communityShare } from "./community";
import type { PickemSeries } from "./pickem-series";

/** Puntos guardados de una predicción, con quién la hizo (un jugador o la IA). */
export interface PointsEntry {
  owner: string;
  isAi: boolean;
  seriesId: string;
  points: number | null;
}

export interface RaceLine {
  owner: string;
  isAi: boolean;
  /** Puntos acumulados tras cada serie jugada, en orden. */
  values: number[];
}

export interface PointsRace {
  /** Series jugadas, en el orden en que se jugaron. */
  steps: string[];
  lines: RaceLine[];
}

type OrderableSeries = Pick<
  PickemSeries,
  "id" | "startsAt" | "status" | "round" | "side" | "position" | "winnerTo" | "loserTo"
>;

const SIDE_ORDER = { swiss: -1, upper: 0, lower: 1, final: 2 } as const;

/**
 * Cuándo se jugó cada serie. No guardamos la hora en que acabó, así que se usa la de inicio; a una
 * serie sin hora se le da la de la primera serie a la que alimenta (se jugó antes que esa).
 */
function playTimes(series: readonly OrderableSeries[]): Map<string, number> {
  const byId = new Map(series.map((item) => [item.id, item]));
  const memo = new Map<string, number>();
  const timeOf = (item: OrderableSeries, depth = 0): number => {
    const known = memo.get(item.id);
    if (known !== undefined) return known;
    let time = item.startsAt ? Date.parse(item.startsAt) : Number.POSITIVE_INFINITY;
    if (!item.startsAt && depth < 16) {
      const next = [item.winnerTo, item.loserTo]
        .map((target) => (target ? byId.get(target.seriesId) : undefined))
        .filter((target): target is OrderableSeries => target !== undefined)
        .map((target) => timeOf(target, depth + 1) - 1);
      if (next.length > 0) time = Math.min(...next);
    }
    memo.set(item.id, time);
    return time;
  };
  for (const item of series) timeOf(item);
  return memo;
}

/** Las series terminadas en el orden en que se jugaron. */
export function playedInOrder<T extends OrderableSeries>(series: readonly T[]): T[] {
  const times = playTimes(series);
  return series
    .filter((item) => item.status === "finished")
    .sort(
      (a, b) =>
        times.get(a.id)! - times.get(b.id)! ||
        SIDE_ORDER[a.side] - SIDE_ORDER[b.side] ||
        a.round - b.round ||
        a.position - b.position,
    );
}

/** La carrera de puntos: lo que lleva cada participante tras cada serie jugada. */
export function pointsRace(
  series: readonly OrderableSeries[],
  entries: readonly PointsEntry[],
): PointsRace {
  const steps = playedInOrder(series).map((item) => item.id);
  const owners = new Map<string, { isAi: boolean; perSeries: Map<string, number> }>();
  for (const entry of entries) {
    const owner = owners.get(entry.owner) ?? { isAi: entry.isAi, perSeries: new Map() };
    owner.perSeries.set(entry.seriesId, entry.points ?? 0);
    owners.set(entry.owner, owner);
  }

  const lines = [...owners].map(([owner, { isAi, perSeries }]) => {
    let total = 0;
    return { owner, isAi, values: steps.map((id) => (total += perSeries.get(id) ?? 0)) };
  });
  return { steps, lines: lines.sort((a, b) => (b.values.at(-1) ?? 0) - (a.values.at(-1) ?? 0)) };
}

export interface TeamTrust {
  teamId: string;
  played: number;
  wins: number;
  /** Media de la comunidad a su favor en sus series con votos; null si nadie votó. */
  backing: number | null;
}

export interface Upset {
  seriesId: string;
  winnerId: string;
  loserId: string;
  /** Porcentaje de la comunidad que iba con el que perdió. */
  share: number;
}

type PlayedSeries = Pick<PickemSeries, "id" | "status" | "teamAId" | "teamBId" | "winnerId">;

/** Por equipo: cuánto confió la comunidad y cuánto cumplió. Más jugadas primero. */
export function teamTrust(
  series: readonly PlayedSeries[],
  community: Readonly<Record<string, CommunitySeries>>,
): TeamTrust[] {
  const teams = new Map<string, { played: number; wins: number; shares: number[] }>();
  for (const item of series) {
    if (item.status !== "finished" || !item.teamAId || !item.teamBId) continue;
    for (const teamId of [item.teamAId, item.teamBId]) {
      const team = teams.get(teamId) ?? { played: 0, wins: 0, shares: [] };
      team.played++;
      if (item.winnerId === teamId) team.wins++;
      const votes = community[item.id];
      if (votes && votes.total > 0) team.shares.push(communityShare(votes, teamId));
      teams.set(teamId, team);
    }
  }
  return [...teams]
    .map(([teamId, { played, wins, shares }]) => ({
      teamId,
      played,
      wins,
      backing:
        shares.length > 0
          ? Math.round(shares.reduce((sum, share) => sum + share, 0) / shares.length)
          : null,
    }))
    .sort((a, b) => b.played - a.played || b.wins - a.wins);
}

/** Series en las que la mayoría (con al menos dos votos) se equivocó, las más claras primero. */
export function upsets(
  series: readonly PlayedSeries[],
  community: Readonly<Record<string, CommunitySeries>>,
): Upset[] {
  return series
    .flatMap((item) => {
      const votes = community[item.id];
      if (item.status !== "finished" || !item.winnerId || !votes || votes.total < 2) return [];
      const loserId = item.winnerId === item.teamAId ? item.teamBId : item.teamAId;
      if (!loserId) return [];
      const share = communityShare(votes, loserId);
      return share > 50 ? [{ seriesId: item.id, winnerId: item.winnerId, loserId, share }] : [];
    })
    .sort((a, b) => b.share - a.share);
}

/** Acierto o fallo de la IA en cada serie jugada, en orden; sin predicción no aparece. */
export function aiStrip(
  series: readonly (OrderableSeries & Pick<PickemSeries, "winnerId">)[],
  aiPicks: Readonly<Record<string, { winnerId: string }>>,
): { seriesId: string; hit: boolean }[] {
  return playedInOrder(series).flatMap((item) => {
    const pick = aiPicks[item.id];
    return pick ? [{ seriesId: item.id, hit: pick.winnerId === item.winnerId }] : [];
  });
}
