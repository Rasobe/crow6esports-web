import { isParticipant, type PublicEntry } from "./entry";
import type { EntryRecord } from "./standings";

/** Lo que cuenta de un torneo acabado: quién jugó y cómo le fue a cada uno. */
export interface FinishedResult {
  /** ISO 8601: el más reciente manda en el nombre que se enseña. */
  finishedAt: string;
  entries: readonly PublicEntry[];
  records: readonly EntryRecord[];
}

/** Lo que suma cada uno en el palmarés. */
export interface HonoursTotals {
  titles: number;
  podiums: number;
  tournaments: number;
  wins: number;
  losses: number;
}

type Ranked<T> = T & HonoursTotals & { position: number };

export type RankedPlayer = Ranked<{ publicId: string; name: string }>;

export type RankedTeam = Ranked<{
  teamId: string;
  name: string;
  tag: string | null;
  logoUrl: string | null;
}>;

/** Quién suma con una inscripción, y cómo se le enseña. */
type Member<T> = { id: string; profile: T };

const EMPTY: HonoursTotals = { titles: 0, podiums: 0, tournaments: 0, wins: 0, losses: 0 };

const byRanking = (a: HonoursTotals & { name: string }, b: HonoursTotals & { name: string }) =>
  b.titles - a.titles ||
  b.podiums - a.podiums ||
  b.wins - a.wins ||
  a.losses - b.losses ||
  a.name.localeCompare(b.name);

const tied = (a: HonoursTotals, b: HonoursTotals) =>
  a.titles === b.titles && a.podiums === b.podiums && a.wins === b.wins && a.losses === b.losses;

/**
 * Suma el resultado de cada inscripción a quien corresponda y ordena: títulos, luego podios, luego
 * series ganadas y por último menos perdidas. Los empatados en todo comparten puesto. Cada uno se
 * enseña como en su torneo más reciente (su nombre, su logo).
 */
function rank<T extends { name: string }>(
  results: readonly FinishedResult[],
  membersOf: (entry: PublicEntry) => Member<T>[],
): Ranked<T>[] {
  const totals = new Map<string, T & HonoursTotals>();
  const lastSeen = new Map<string, string>();
  for (const { finishedAt, entries, records } of results) {
    for (const entry of entries.filter(isParticipant)) {
      const record = records.find((item) => item.entryId === entry.id);
      if (!record) continue;
      for (const { id, profile } of membersOf(entry)) {
        const current = totals.get(id) ?? { ...profile, ...EMPTY };
        const newer = finishedAt >= (lastSeen.get(id) ?? "");
        if (newer) lastSeen.set(id, finishedAt);
        totals.set(id, {
          ...current,
          ...(newer ? profile : {}),
          titles: current.titles + (record.place === 1 ? 1 : 0),
          podiums: current.podiums + (record.place !== null && record.place <= 3 ? 1 : 0),
          tournaments: current.tournaments + 1,
          wins: current.wins + record.wins,
          losses: current.losses + record.losses,
        });
      }
    }
  }
  const sorted = [...totals.values()].sort(byRanking);
  return sorted.map((item, index) => {
    let position = index + 1;
    for (let i = index - 1; i >= 0 && tied(sorted[i]!, item); i--) position = i + 1;
    return { ...item, position };
  });
}

/**
 * El ranking de jugadores. Cada jugador de un equipo se lleva el resultado del equipo, también los
 * suplentes. Sin perfil (cuenta borrada) no se puede sumar a nadie y no sale.
 */
export const rankPlayers = (results: readonly FinishedResult[]): RankedPlayer[] =>
  rank(results, (entry) =>
    entry.players.flatMap(({ publicId, displayName }) =>
      publicId ? [{ id: publicId, profile: { publicId, name: displayName } }] : [],
    ),
  );

/**
 * El ranking de equipos: solo los torneos por equipos, sumando por equipo aunque cambie de nombre.
 * Un equipo borrado ya no tiene ficha y no sale.
 */
export const rankTeams = (results: readonly FinishedResult[]): RankedTeam[] =>
  rank(results, ({ teamId, name, tag, logoUrl }) =>
    teamId ? [{ id: teamId, profile: { teamId, name, tag, logoUrl } }] : [],
  );
