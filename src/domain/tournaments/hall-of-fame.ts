import { isParticipant, type PublicEntry } from "./entry";
import type { EntryRecord } from "./standings";

/** Lo que cuenta de un torneo acabado: quién jugó y cómo le fue a cada uno. */
export interface FinishedResult {
  /** ISO 8601: el más reciente manda en el nombre que se enseña. */
  finishedAt: string;
  entries: readonly PublicEntry[];
  records: readonly EntryRecord[];
}

export interface RankedPlayer {
  publicId: string;
  name: string;
  /** Puesto en el ranking; lo comparten los empatados en todo. */
  position: number;
  titles: number;
  podiums: number;
  tournaments: number;
  wins: number;
  losses: number;
}

type Totals = Omit<RankedPlayer, "position">;

const byRanking = (a: Totals, b: Totals) =>
  b.titles - a.titles ||
  b.podiums - a.podiums ||
  b.wins - a.wins ||
  a.losses - b.losses ||
  a.name.localeCompare(b.name);

const tied = (a: Totals, b: Totals) =>
  a.titles === b.titles && a.podiums === b.podiums && a.wins === b.wins && a.losses === b.losses;

/**
 * El ranking de jugadores de los torneos acabados: títulos, luego podios, luego series ganadas y
 * por último menos perdidas. Cada jugador de un equipo se lleva el resultado del equipo, también
 * los suplentes. Sin perfil (cuenta borrada) no se puede sumar a nadie y no sale.
 */
export function rankPlayers(results: readonly FinishedResult[]): RankedPlayer[] {
  const totals = new Map<string, Totals>();
  /** Cuándo acabó el último torneo de cada uno: su nombre de entonces es el que se enseña. */
  const lastSeen = new Map<string, string>();
  for (const { finishedAt, entries, records } of results) {
    for (const entry of entries.filter(isParticipant)) {
      const record = records.find((item) => item.entryId === entry.id);
      if (!record) continue;
      for (const player of entry.players) {
        if (!player.publicId) continue;
        const current = totals.get(player.publicId) ?? {
          publicId: player.publicId,
          name: player.displayName,
          titles: 0,
          podiums: 0,
          tournaments: 0,
          wins: 0,
          losses: 0,
        };
        const newer = finishedAt >= (lastSeen.get(player.publicId) ?? "");
        if (newer) lastSeen.set(player.publicId, finishedAt);
        totals.set(player.publicId, {
          ...current,
          name: newer ? player.displayName : current.name,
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
  return sorted.map((player, index) => {
    let position = index + 1;
    for (let i = index - 1; i >= 0 && tied(sorted[i]!, player); i--) position = i + 1;
    return { ...player, position };
  });
}
