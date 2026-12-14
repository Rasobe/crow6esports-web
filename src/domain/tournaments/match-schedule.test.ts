import { describe, expect, it } from "vitest";
import { estimateStartTimes } from "./match-schedule";
import { buildTournamentBracket, type TournamentMatch } from "./tournament-bracket";

const START = "2027-01-10T18:00:00.000Z";
const EARLY = new Date("2027-01-10T17:00:00.000Z");
const at = (time: string) => `2027-01-10T${time}:00.000Z`;

function bracket(
  size: number,
  format: "single_elim" | "double_elim" = "single_elim",
  startsAt: string | null = START,
): TournamentMatch[] {
  let id = 0;
  return buildTournamentBracket(
    { id: "t", bestOf: { upper: 5, lower: 5, final: 7, swiss: 5 }, grandFinalReset: false },
    format,
    Array.from({ length: size }, (_, index) => ({ id: `e${index}`, seed: index + 1 })),
    () => `m${++id}`,
  ).map((match) => (match.teamAId && match.teamBId ? { ...match, startsAt } : match));
}
const pick = (matches: TournamentMatch[], side: string, round: number) =>
  matches.find((match) => match.side === side && match.round === round)!;

describe("estimateStartTimes", () => {
  it("encadena las rondas: 40 minutos por Bo5 y 10 de margen", () => {
    const matches = bracket(8);
    const estimates = estimateStartTimes(matches, EARLY);
    expect(estimates.get(pick(matches, "upper", 1).id)).toBeUndefined();
    expect(estimates.get(pick(matches, "upper", 2).id)).toBe(at("18:50"));
    expect(estimates.get(pick(matches, "final", 1).id)).toBe(at("19:40"));
  });

  it("estima también el cuadro inferior", () => {
    const matches = bracket(8, "double_elim");
    const estimates = estimateStartTimes(matches, EARLY);
    expect(estimates.size).toBe(matches.filter((match) => !match.startsAt).length);
  });

  it("respeta la hora puesta a mano", () => {
    const matches = bracket(8).map((match) =>
      match.side === "upper" && match.round === 2 && match.position === 0
        ? { ...match, startsAt: at("21:00") }
        : match,
    );
    const estimates = estimateStartTimes(matches, EARLY);
    expect(estimates.get(pick(matches, "final", 1).id)).toBe(at("21:50"));
  });

  it("se retrasa si un partido se alarga", () => {
    const matches = bracket(4);
    const estimates = estimateStartTimes(matches, new Date(at("19:03")));
    expect(estimates.get(pick(matches, "final", 1).id)).toBe(at("19:15"));
  });

  it("no se inventa una hora si falta la del partido anterior", () => {
    expect(estimateStartTimes(bracket(8, "single_elim", null), EARLY).size).toBe(0);
  });
});
