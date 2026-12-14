import { describe, expect, it } from "vitest";
import type { BracketFormat } from "@/domain/brackets/series";
import { buildTournamentBracket } from "@/domain/tournaments/tournament-bracket";
import { bracketSections, layoutRounds, matchRoundTitle } from "./bracket-view";

const t = (key: string, params?: Record<string, string | number>) =>
  params ? `${key}:${params.n}` : key;

function bracket(format: BracketFormat, size: number) {
  let id = 0;
  return buildTournamentBracket(
    { id: "t", bestOf: { upper: 5, lower: 5, final: 7, swiss: 5 }, grandFinalReset: false },
    format,
    Array.from({ length: size }, (_, index) => ({ id: `e${index + 1}`, seed: index + 1 })),
    () => `m${++id}`,
  );
}

const titles = (format: BracketFormat, size: number) =>
  bracketSections(bracket(format, size), t).map(({ rounds }) => rounds.map(({ title }) => title));

describe("bracketSections", () => {
  it("no dibuja nada sin cuadro", () => {
    expect(bracketSections([], t)).toEqual([]);
  });

  it("nombra las últimas rondas de la eliminación simple", () => {
    expect(titles("single_elim", 8)).toEqual([
      ["rounds.quarterfinals", "rounds.semifinals", "rounds.final"],
    ]);
    expect(titles("single_elim", 32)[0]?.[0]).toBe("rounds.n:1");
    // Con 6 equipos la primera ronda solo tiene 2 cruces, pero sigue siendo la de cuartos
    expect(titles("single_elim", 6)[0]?.[0]).toBe("rounds.quarterfinals");
  });

  it("separa el cuadro superior y el inferior", () => {
    expect(titles("double_elim", 8)).toEqual([
      ["rounds.n:1", "rounds.n:2", "rounds.upper_final", "rounds.grand_final"],
      ["rounds.n:1", "rounds.n:2", "rounds.n:3", "rounds.lower_final"],
    ]);
  });
});

describe("layoutRounds", () => {
  const layout = (format: BracketFormat, size: number) =>
    bracketSections(bracket(format, size), t).map(({ rounds }) => {
      const { rows, places } = layoutRounds(rounds);
      return { rows, byRound: rounds.map((r) => r.matches.map((m) => places.get(m.id)!)) };
    });

  it("centra cada partido entre los dos que lo alimentan", () => {
    const [{ rows, byRound }] = layout("single_elim", 8) as [ReturnType<typeof layout>[0]];
    expect(rows).toBe(4);
    expect(byRound.map((round) => round.map(({ row }) => row))).toEqual([
      [0, 1, 2, 3],
      [0.5, 2.5],
      [1.5],
    ]);
    expect(byRound[0]!.map(({ drop }) => drop)).toEqual([0.5, -0.5, 0.5, -0.5]);
    expect(byRound[2]![0]).toEqual({ row: 1.5, drop: null, isFed: true });
  });

  it("nunca pisa dos partidos de la misma ronda", () => {
    for (const format of ["single_elim", "double_elim"] as const) {
      for (let size = 4; size <= 33; size++) {
        for (const { byRound } of layout(format, size)) {
          for (const round of byRound) {
            const taken = round.map(({ row }) => row).toSorted((a, b) => a - b);
            taken.slice(1).forEach((row, index) => {
              expect(row - taken[index]!).toBeGreaterThanOrEqual(1);
            });
          }
        }
      }
    }
  });
});

describe("matchRoundTitle", () => {
  it("dice el bloque solo si hay dos", () => {
    const single = bracket("single_elim", 4);
    expect(matchRoundTitle(single[0]!, single, t)).toBe("rounds.semifinals");
    const double = bracket("double_elim", 8);
    const lower = double.find((match) => match.side === "lower")!;
    expect(matchRoundTitle(lower, double, t)).toBe("bracket.lower · rounds.n:1");
  });
});
