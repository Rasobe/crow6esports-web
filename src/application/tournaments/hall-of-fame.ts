import {
  rankPlayers,
  rankTeams,
  type RankedPlayer,
  type RankedTeam,
} from "@/domain/tournaments/hall-of-fame";
import { tournamentStandings } from "@/domain/tournaments/standings";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import { getTournamentPage, type TournamentPage } from "./tournaments";

export interface ChampionsCard {
  tournament: Tournament;
  podium: TournamentPage["podium"];
}

export interface HallOfFame {
  /** Los torneos públicos acabados, del más reciente al más antiguo. */
  champions: ChampionsCard[];
  ranking: RankedPlayer[];
  /** La vitrina: los mejores equipos de los torneos por equipos. */
  teams: RankedTeam[];
}

/** Los que salen en el ranking: bastan para ver quién destaca sin una tabla interminable. */
export const RANKING_SIZE = 20;
/** Los equipos de la vitrina: un podio. */
export const SHOWCASE_SIZE = 3;

/**
 * El palmarés: el podio de cada torneo público acabado y el ranking de jugadores. Un torneo que
 * no se pueda leer se queda fuera en vez de tumbar la página.
 */
export async function getHallOfFame(directory: TournamentDirectory): Promise<HallOfFame> {
  const finished = (await directory.listPublic()).filter(
    (tournament) => tournament.status === "finished",
  );
  const pages = await Promise.all(
    finished.map(async (tournament) => {
      try {
        return await getTournamentPage(directory, tournament.slug);
      } catch (error) {
        console.error(`The results of ${tournament.slug} could not be read`, error);
        return null;
      }
    }),
  );
  const read = pages
    .filter((page): page is TournamentPage => page !== null && page.podium.length > 0)
    .sort((a, b) => (b.tournament.finishedAt ?? "").localeCompare(a.tournament.finishedAt ?? ""));
  const results = read.map((page) => ({
    finishedAt: page.tournament.finishedAt ?? page.tournament.startsAt,
    entries: page.entries,
    records: tournamentStandings(
      page.matches,
      page.entries.map((entry) => entry.id),
    ),
  }));
  return {
    champions: read.map((page) => ({ tournament: page.tournament, podium: page.podium })),
    ranking: rankPlayers(results).slice(0, RANKING_SIZE),
    teams: rankTeams(results).slice(0, SHOWCASE_SIZE),
  };
}
