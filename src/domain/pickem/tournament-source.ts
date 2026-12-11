import { hasConsecutiveSeeds, hasValidRoster, PLAYERS_MAX, type PickemTeam } from "./pickem-event";

/** Un equipo tal como llega de la página del torneo, antes de guardarlo. */
export type ImportedTeam = Pick<PickemTeam, "name" | "region" | "seed" | "players">;

/** Puerto: de dónde se leen los equipos de un torneo (hoy, Liquipedia). */
export interface TournamentSource {
  /** Null si la dirección no es de un torneo que se pueda leer. */
  fetchTeams(url: string): Promise<ImportedTeam[] | null>;
}

export type ImportProblem =
  { error: "no_teams" } | { error: "bad_seeds" } | { error: "incomplete_rosters"; teams: string[] };

/** Titulares primero y, como mucho, un suplente: lo que admite el Pick'em. */
export const trimRoster = (starters: readonly string[], subs: readonly string[]): string[] =>
  [...starters, ...subs].slice(0, PLAYERS_MAX);

/** Lo importado se puede guardar tal cual: hay equipos, seeds 1..N y plantillas completas. */
export function checkImport(teams: readonly ImportedTeam[]): ImportProblem | null {
  if (teams.length === 0) return { error: "no_teams" };
  if (!hasConsecutiveSeeds(teams)) return { error: "bad_seeds" };
  const incomplete = teams.filter((team) => !hasValidRoster(team.players)).map((team) => team.name);
  return incomplete.length > 0 ? { error: "incomplete_rosters", teams: incomplete } : null;
}
