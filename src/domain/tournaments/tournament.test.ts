import { describe, expect, it } from "vitest";
import { needsTeam, nextTournamentStatus, startersFor } from "./tournament";

describe("modalidades", () => {
  it("pide los titulares de cada modalidad y equipo salvo en 1v1", () => {
    expect((["1v1", "2v2", "3v3"] as const).map(startersFor)).toEqual([1, 2, 3]);
    expect((["1v1", "2v2", "3v3"] as const).map(needsTeam)).toEqual([false, true, true]);
  });
});

describe("nextTournamentStatus", () => {
  it("recorre el ciclo de vida y se detiene al terminar", () => {
    expect(nextTournamentStatus("draft")).toBe("registration");
    expect(nextTournamentStatus("registration")).toBe("check_in");
    expect(nextTournamentStatus("check_in")).toBe("live");
    expect(nextTournamentStatus("live")).toBe("finished");
    expect(nextTournamentStatus("finished")).toBeNull();
  });
});
