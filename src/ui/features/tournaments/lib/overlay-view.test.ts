import { describe, expect, it } from "vitest";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { BracketSection } from "./bracket-view";
import { visibleSections } from "./overlay-view";

const round = (id: string, count: number, status: "finished" | "pending") => ({
  id,
  title: id,
  matches: Array.from({ length: count }, () => ({ status }) as TournamentMatch),
});
const ids = (sections: BracketSection[]) =>
  sections.map(({ rounds }) => rounds.map(({ id }) => id));

describe("visibleSections", () => {
  it("quita las primeras rondas jugadas solo si no caben", () => {
    const upper = {
      id: "upper" as const,
      rounds: [round("r1", 16, "finished"), round("r2", 8, "finished"), round("r3", 4, "pending")],
    };
    const big = { id: "upper" as const, rounds: [round("r1", 16, "pending"), ...upper.rounds] };
    expect(ids(visibleSections([upper], null))).toEqual([["r2", "r3"]]);
    expect(ids(visibleSections([big], null))[0]).toHaveLength(4);
  });

  it("enseña solo el cuadro pedido, o todo si no existe", () => {
    const sections: BracketSection[] = [
      { id: "upper", rounds: [round("u", 1, "pending")] },
      { id: "lower", rounds: [round("l", 1, "pending")] },
    ];
    expect(ids(visibleSections(sections, "lower"))).toEqual([["l"]]);
    expect(visibleSections(sections, "otra")).toHaveLength(2);
  });
});
