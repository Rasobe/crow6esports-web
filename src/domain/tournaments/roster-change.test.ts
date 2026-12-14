import { describe, expect, it } from "vitest";
import { canChangeRoster, hasRosterVacancy } from "./roster-change";

const players = (starters: number, substitutes: number) => [
  ...Array.from({ length: starters }, () => ({ isStarter: true })),
  ...Array.from({ length: substitutes }, () => ({ isStarter: false })),
];

describe("canChangeRoster", () => {
  const entry = { status: "accepted", disqualifiedAt: null } as const;

  it("solo en equipos, hasta que termina el torneo", () => {
    expect(canChangeRoster({ mode: "2v2", status: "live" }, entry)).toBe(true);
    expect(canChangeRoster({ mode: "2v2", status: "check_in" }, entry)).toBe(true);
    expect(canChangeRoster({ mode: "2v2", status: "finished" }, entry)).toBe(false);
    expect(canChangeRoster({ mode: "1v1", status: "live" }, entry)).toBe(false);
  });

  it("no si está fuera o descalificado", () => {
    const live = { mode: "3v3", status: "live" } as const;
    expect(canChangeRoster(live, { ...entry, status: "rejected" })).toBe(false);
    expect(canChangeRoster(live, { ...entry, disqualifiedAt: "2027-01-10" })).toBe(false);
  });
});

describe("hasRosterVacancy", () => {
  it("con menos titulares de los necesarios o menos de 2 suplentes", () => {
    expect(hasRosterVacancy("2v2", players(2, 2))).toBe(false);
    expect(hasRosterVacancy("2v2", players(1, 2))).toBe(true);
    expect(hasRosterVacancy("3v3", players(3, 1))).toBe(true);
  });
});
