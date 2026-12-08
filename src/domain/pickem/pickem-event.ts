export const EVENT_FORMATS = ["single_elim", "double_elim"] as const;
export type EventFormat = (typeof EVENT_FORMATS)[number];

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
