import { describe, expect, it } from "vitest";
import { readKeptRoster } from "./kept-roster";

describe("readKeptRoster", () => {
  it("recupera el puesto de cada jugador", () => {
    const kept = readKeptRoster(
      new URLSearchParams({ team: "kraken", starters: "ana,leo", substitutes: "eva" }),
    );
    expect(kept?.targetId).toBe("kraken");
    expect(["ana", "leo", "eva", "zoe"].map((id) => kept?.roleOf(id))).toEqual([
      "starter",
      "starter",
      "substitute",
      "",
    ]);
  });

  it("conserva también una alineación vacía", () => {
    const kept = readKeptRoster(new URLSearchParams({ entry: "e", starters: "", substitutes: "" }));
    expect(kept?.targetId).toBe("e");
    expect(kept?.roleOf("ana")).toBe("");
  });

  it("al elegir equipo no hay nada que recuperar", () => {
    expect(readKeptRoster(new URLSearchParams({ team: "kraken" }))).toBeNull();
    expect(readKeptRoster(new URLSearchParams())).toBeNull();
  });
});
