import type { EventStatus } from "./pickem-event";

/** Lo que hizo un jugador en un evento: totales, nunca sus predicciones concretas. */
export interface EventResult {
  eventSlug: string;
  eventName: string;
  season: number;
  startsOn: string;
  status: EventStatus;
  points: number;
  hits: number;
  /** Predicciones ya puntuadas (series jugadas). */
  decided: number;
  /** Puesto entre jugadores, sin contar a la IA. */
  rank: number;
  players: number;
  aiPoints: number;
}

export interface PlayerHistory {
  displayName: string;
  avatarUrl: string | null;
  /** Del evento más reciente al más antiguo. */
  events: EventResult[];
}

export interface PlayerSummary {
  events: number;
  points: number;
  /** Aciertos entre predicciones puntuadas; null sin ninguna puntuada. */
  accuracy: number | null;
  bestRank: number | null;
  /** Eventos terminados en los que acabó por delante de la IA. */
  aheadOfAi: number;
  finished: number;
}

export function summarizePlayer(events: readonly EventResult[]): PlayerSummary {
  const decided = events.reduce((sum, event) => sum + event.decided, 0);
  const hits = events.reduce((sum, event) => sum + event.hits, 0);
  const finished = events.filter((event) => event.status === "finished");
  return {
    events: events.length,
    points: events.reduce((sum, event) => sum + event.points, 0),
    accuracy: decided > 0 ? hits / decided : null,
    bestRank: events.length > 0 ? Math.min(...events.map((event) => event.rank)) : null,
    aheadOfAi: finished.filter((event) => event.points > event.aiPoints).length,
    finished: finished.length,
  };
}
