import { describe, expect, it } from "vitest";
import type { BracketFormat } from "@/domain/brackets/series";
import { buildTournamentBracket } from "@/domain/tournaments/tournament-bracket";
import { bracketSections } from "./bracket-view";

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
