import { tournamentChampion, type TournamentMatch } from "./tournament-bracket";

/** Cómo le fue a un equipo en un torneo. */
export interface EntryRecord {
  entryId: string;
  /** Series ganadas y perdidas (las de incomparecencia también cuentan). */
  wins: number;
  losses: number;
  /**
   * Puesto final, compartido por los que caen en la misma ronda: `place` 3 y `placeTo` 4 es
   * "3.º-4.º". Null mientras el torneo no tenga campeón.
   */
  place: number | null;
  placeTo: number | null;
}

type Played = Pick<
  TournamentMatch,
  "side" | "round" | "status" | "teamAId" | "teamBId" | "winnerId"
>;

const isPlayed = (match: Played) =>
  match.status === "finished" && match.teamAId !== null && match.teamBId !== null;

/**
 * Lo lejos que llega quien pierde ese partido. Vale para los tres formatos: en doble eliminación
 * solo eliminan las derrotas del lower y la final, que van por delante de las del upper; y quien
 * cae en el suizo queda por detrás de todo el cuadro final.
 */
function depth({ side, round }: Pick<Played, "side" | "round">): number {
  const SIDE = { swiss: 0, upper: 1000, lower: 2000, final: 3000 } as const;
  return SIDE[side] + round;
}

/** El balance de cada inscripción y, con el torneo decidido, su puesto. */
export function tournamentStandings(
  matches: readonly TournamentMatch[],
  entryIds: readonly string[],
): EntryRecord[] {
  const played = matches.filter(isPlayed);
  const champion = tournamentChampion(matches);
  const records = entryIds.map((entryId) => {
    const own = played.filter((match) => match.teamAId === entryId || match.teamBId === entryId);
    const lost = own.filter((match) => match.winnerId !== entryId);
    return {
      entryId,
      wins: own.length - lost.length,
      losses: lost.length,
      // Hasta dónde llegó: su última derrota; el campeón, por delante de todos
      reach: entryId === champion ? Infinity : Math.max(-1, ...lost.map((match) => depth(match))),
    };
  });
  return records.map(({ reach, ...record }) => {
    if (!champion) return { ...record, place: null, placeTo: null };
    const ahead = records.filter((other) => other.reach > reach).length;
    const tied = records.filter((other) => other.reach === reach).length;
    return { ...record, place: ahead + 1, placeTo: ahead + tied };
  });
}

/** Lo que suma un equipo o un jugador en todos sus torneos. */
export interface CareerSummary {
  tournaments: number;
  titles: number;
  /** Veces entre los tres primeros. */
  podiums: number;
  wins: number;
  losses: number;
}

export function careerSummary(records: readonly Pick<EntryRecord, "wins" | "losses" | "place">[]) {
  return records.reduce<CareerSummary>(
    (sum, { wins, losses, place }) => ({
      tournaments: sum.tournaments + 1,
      titles: sum.titles + (place === 1 ? 1 : 0),
      podiums: sum.podiums + (place !== null && place <= 3 ? 1 : 0),
      wins: sum.wins + wins,
      losses: sum.losses + losses,
    }),
    { tournaments: 0, titles: 0, podiums: 0, wins: 0, losses: 0 },
  );
}

/** Los tres primeros puestos, en orden; los terceros pueden ser dos (semifinalistas). */
export const podiumOf = (records: readonly EntryRecord[]): EntryRecord[] =>
  records
    .filter((record) => record.place !== null && record.place <= 3)
    .toSorted((a, b) => a.place! - b.place!);

/** Lo que se jugó en todo el torneo; los resultados puestos por un admin no traen partidas. */
export function tournamentTotals(matches: readonly TournamentMatch[]) {
  const played = matches.filter(isPlayed);
  const games = played.flatMap((match) => match.games ?? []);
  return {
    series: played.length,
    games: games.length,
    goals: games.reduce((sum, game) => sum + game.a + game.b, 0),
  };
}
