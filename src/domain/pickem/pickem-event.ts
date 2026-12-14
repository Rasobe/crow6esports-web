import { BRACKET_FORMATS, type BracketFormat } from "@/domain/brackets/series";

export const EVENT_FORMATS = BRACKET_FORMATS;
export type EventFormat = BracketFormat;

export const EVENT_STATUSES = ["draft", "open", "live", "finished"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const PLAYERS_MIN = 3;
export const PLAYERS_MAX = 4;

export interface PickemEvent {
  id: string;
  slug: string;
  name: string;
  /** Fechas del evento en formato ISO (YYYY-MM-DD). */
  startsOn: string;
  endsOn: string;
  format: EventFormat;
  status: EventStatus;
  /** Temporada RLCS a la que suma en el ranking de temporada. */
  season: number;
}

export interface PickemTeam {
  id: string;
  eventId: string;
  name: string;
  logoUrl: string | null;
  region: string;
  /** 1 es el mejor cabeza de serie. */
  seed: number;
  players: readonly string[];
  /** Hasta 6 caracteres. Los equipos importados de Liquipedia no lo tienen. */
  tag?: string | null;
  /** Peak de MMR de 2v2 de cada jugador, en el orden de `players`; null si no se conoce. */
  playerMmr?: readonly (number | null)[] | null;
}

/**
 * Temporada que se propone al crear un evento: la RLCS arranca con el Kick-Off de finales de año,
 * así que lo que empieza de octubre en adelante cuenta para la temporada siguiente.
 */
export function suggestedSeason(startsOn: string): number {
  const [year, month] = startsOn.split("-").map(Number);
  return month >= 10 ? year + 1 : year;
}

/** Un equipo necesita 3 titulares y, como mucho, un suplente. */
export function hasValidRoster(players: readonly string[]): boolean {
  const names = players.map((player) => player.trim()).filter(Boolean);
  return names.length >= PLAYERS_MIN && names.length <= PLAYERS_MAX;
}

/** Los seeds deben ser 1..N sin huecos ni repetidos para poder cruzar el cuadro. */
export function hasConsecutiveSeeds(teams: readonly Pick<PickemTeam, "seed">[]): boolean {
  const seeds = teams.map((team) => team.seed).sort((a, b) => a - b);
  return seeds.every((seed, index) => seed === index + 1);
}
