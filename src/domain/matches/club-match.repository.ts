import type { ClubMatch } from "./club-match";

export interface ClubMatchRepository {
  /** Todos los partidos, sin orden. */
  findAll(): Promise<ClubMatch[]>;
}
