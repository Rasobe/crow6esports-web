import { describe, expect, it } from "vitest";
import { blueSlotOf, confirmedAccounts, guessMatch, matchAs, normalizeName } from "./game-matching";
import { entry, game, HALCONES, match, NEBULA, player } from "./received-game.fixtures";

const none = { confirmed: new Map<string, string>(), trackers: new Map<string, string>() };
const context = {
  matches: [match("m1")],
  entries: [HALCONES, NEBULA],
  accounts: none,
  isSwapped: false,
};
const people = (found: { players: ReadonlyMap<number, string> } | null) =>
  Object.fromEntries(found?.players ?? []);

describe("normalizeName", () => {
  it("ignores accents, case and symbols", () => {
    expect(normalizeName("xX_Díaz_Xx")).toBe("xxdiazxx");
    expect(normalizeName("★★★")).toBe("");
  });
});

describe("guessMatch", () => {
  it("finds the series and which team is blue from the players", () => {
    const found = guessMatch(game(), context);
    expect(found).toMatchObject({ matchId: "m1", blueSlot: "a", isSure: true });
    expect(people(found)).toEqual({ 0: "ana", 1: "beto", 2: "caro", 3: "dani" });

    const turned = game({
      players: game().players.map((item) => ({
        ...item,
        side: item.side === "blue" ? ("orange" as const) : ("blue" as const),
      })),
    });
    expect(guessMatch(turned, context)).toMatchObject({ blueSlot: "b", isSure: true });
  });

  it("trusts the account over the name, which anyone can copy", () => {
    const accounts = {
      confirmed: new Map([["Epic|Ana|0", "beto"]]),
      trackers: new Map([["ana", "epic/Beto"]]),
    };
    expect(people(guessMatch(game(), { ...context, accounts }))).toMatchObject({
      0: "beto",
      1: "ana",
    });
  });

  it("recognises a Steam player by the account and not by the name", () => {
    const accounts = { ...none, trackers: new Map([["ana", "steam/7656119"]]) };
    const steam = game({
      players: [
        player(0, "blue", "???", { account: "Steam|7656119|0" }),
        player(1, "orange", "Caro"),
      ],
    });
    expect(people(guessMatch(steam, { ...context, accounts }))).toEqual({ 0: "ana", 1: "caro" });
  });

  it("does not take a couple of letters in common for the same player", () => {
    const short = entry("halcones", "Halcones", ["Al"]);
    const found = guessMatch(
      game({ onAirMatchId: "m1", players: [player(0, "blue", "Alberto")] }),
      { ...context, entries: [short, NEBULA] },
    );
    expect(people(found)).toEqual({});
    expect(found?.isSure).toBe(false);
  });

  it("falls back to the series on air, with the sides of the desk", () => {
    const strangers = game({
      onAirMatchId: "m1",
      players: [player(0, "blue", "Zzzz"), player(1, "orange", "Yyyy")],
    });
    expect(guessMatch(strangers, context)).toMatchObject({ blueSlot: "a", isSure: false });
    expect(guessMatch(strangers, { ...context, isSwapped: true })?.blueSlot).toBe("b");
    expect(guessMatch({ ...strangers, onAirMatchId: null }, context)).toBeNull();
  });

  it("prefers an open series when the same teams meet again", () => {
    const matches = [match("old", { status: "finished" }), match("new")];
    expect(guessMatch(game(), { ...context, matches })?.matchId).toBe("new");
  });

  it("uses the team names when no player is recognised", () => {
    const named = game({
      teamNames: { blue: "NEBULA", orange: "halcones" },
      players: [player(0, "blue", "Zzzz")],
    });
    expect(guessMatch(named, context)).toMatchObject({ matchId: "m1", blueSlot: "b" });
  });
});

describe("matchAs", () => {
  it("looks for the players in the teams that the reviewer chose", () => {
    expect(people(matchAs(game(), match("m1"), "b", context))).toEqual({});
  });
});

describe("confirmedAccounts", () => {
  it("learns who is behind each account", () => {
    const known = game({ players: [player(0, "blue", "Ana", { publicId: "ana" } as object)] });
    expect([...confirmedAccounts([known, game()])]).toEqual([["Epic|Ana|0", "ana"]]);
  });
});

describe("blueSlotOf", () => {
  it("tells which team is blue from who is playing", () => {
    const { players } = game();
    const turned = players.map((item) => ({
      ...item,
      side: item.side === "blue" ? ("orange" as const) : ("blue" as const),
    }));
    expect(blueSlotOf(players, match("m1"), context)).toBe("a");
    expect(blueSlotOf(turned, match("m1"), context)).toBe("b");
  });

  it("does not guess when nobody is recognised or it is a tie", () => {
    expect(blueSlotOf([player(0, "blue", "???")], match("m1"), context)).toBeNull();
    const mixed = [player(0, "blue", "Ana"), player(1, "orange", "Beto")];
    expect(blueSlotOf(mixed, match("m1"), context)).toBeNull();
  });
});
