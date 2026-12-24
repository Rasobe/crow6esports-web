import { describe, expect, it } from "vitest";
import type { BracketFormat } from "@/domain/brackets/series";
import { careerSummary, podiumOf, tournamentStandings, tournamentTotals } from "./standings";
import {
  applyTournamentResult,
  buildTournamentBracket,
  type TournamentMatch,
} from "./tournament-bracket";
import type { Tournament } from "./tournament";

const ENTRIES = ["e1", "e2", "e3", "e4"];
const rules = {
  id: "t",
  bestOf: { upper: 3, lower: 3, final: 3, swiss: 3 },
  grandFinalReset: false,
  maxRank: null,
  registrationClosesAt: null,
  secondDayStartsAt: null,
  finishedAt: null,
  dataPurgedAt: null,
  logo: null,
} as Pick<Tournament, "id" | "bestOf" | "grandFinalReset">;

function build(format: BracketFormat): TournamentMatch[] {
  let id = 0;
  return buildTournamentBracket(
    rules,
    format,
    ENTRIES.map((entryId, index) => ({ id: entryId, seed: index + 1 })),
    () => `m${++id}`,
  );
}

/** Juega todo lo que esté listo; gana siempre el mejor seed (el número más bajo). */
function playOut(matches: TournamentMatch[]): TournamentMatch[] {
  let current = matches;
  for (;;) {
    const next = current.find(
      (match) => match.status !== "finished" && match.teamAId && match.teamBId,
    );
    if (!next) return current;
    const aWins = next.teamAId! < next.teamBId!;
    const result = applyTournamentResult(
      current,
      next.id,
      aWins ? { scoreA: 2, scoreB: 0 } : { scoreA: 0, scoreB: 2 },
    );
    if (!result.ok) throw new Error(result.error);
    current = current.map((match) => result.changed.find((item) => item.id === match.id) ?? match);
  }
}

const byId = (records: ReturnType<typeof tournamentStandings>) =>
  Object.fromEntries(records.map(({ entryId, ...rest }) => [entryId, rest]));

describe("tournamentStandings", () => {
  it("en eliminación simple comparten puesto los que caen en semifinales", () => {
    const records = byId(tournamentStandings(playOut(build("single_elim")), ENTRIES));
    expect(records.e1).toEqual({ wins: 2, losses: 0, place: 1, placeTo: 1 });
    expect(records.e2).toEqual({ wins: 1, losses: 1, place: 2, placeTo: 2 });
    expect(records.e3).toMatchObject({ place: 3, placeTo: 4 });
    expect(records.e4).toMatchObject({ place: 3, placeTo: 4 });
  });

  it("en doble eliminación solo eliminan las derrotas del lower y la final", () => {
    const records = byId(tournamentStandings(playOut(build("double_elim")), ENTRIES));
    expect(records.e1).toMatchObject({ place: 1 });
    expect(records.e2).toMatchObject({ place: 2, placeTo: 2 });
    expect(records.e3).toMatchObject({ place: 3, placeTo: 3 });
    expect(records.e4).toMatchObject({ place: 4, placeTo: 4, wins: 0, losses: 2 });
  });

  it("sin campeón da el balance pero no el puesto", () => {
    const [first, ...rest] = build("single_elim");
    const started = applyTournamentResult([first!, ...rest], first!.id, { scoreA: 2, scoreB: 1 });
    if (!started.ok) throw new Error(started.error);
    const matches = [first!, ...rest].map(
      (match) => started.changed.find((item) => item.id === match.id) ?? match,
    );
    const records = tournamentStandings(matches, ENTRIES);
    expect(records.every((record) => record.place === null)).toBe(true);
    expect(records.reduce((sum, record) => sum + record.wins + record.losses, 0)).toBe(2);
  });
});

describe("podiumOf", () => {
  it("deja a los dos semifinalistas en el tercer puesto", () => {
    const podium = podiumOf(tournamentStandings(playOut(build("single_elim")), ENTRIES));
    expect(podium.map(({ entryId, place }) => [entryId, place])).toEqual([
      ["e1", 1],
      ["e2", 2],
      ["e3", 3],
      ["e4", 3],
    ]);
  });
});

describe("tournamentTotals", () => {
  it("cuenta series, partidas y goles de lo jugado", () => {
    const matches = playOut(build("single_elim")).map((match, index) =>
      index === 0
        ? {
            ...match,
            games: [
              { a: 3, b: 1 },
              { a: 2, b: 0 },
            ],
          }
        : match,
    );
    expect(tournamentTotals(matches)).toEqual({ series: 3, games: 2, goals: 6 });
  });
});

describe("careerSummary", () => {
  it("suma torneos, títulos, podios y series", () => {
    expect(
      careerSummary([
        { wins: 3, losses: 0, place: 1 },
        { wins: 1, losses: 1, place: 3 },
        { wins: 0, losses: 1, place: null },
      ]),
    ).toEqual({ tournaments: 3, titles: 1, podiums: 2, wins: 4, losses: 2 });
  });
});
