import { describe, expect, it } from "vitest";
import type { TournamentEntry } from "./entry";
import type { ReceivedGame } from "./received-game";
import { entry, game, HALCONES, match, NEBULA } from "./received-game.fixtures";
import type { TournamentMatch } from "./tournament-bracket";
import { isReplayWindowOver, tournamentBadges, type BadgeAward } from "./tournament-badges";

const confirmed = (number: number, extra: Partial<ReceivedGame> = {}): ReceivedGame => {
  const base = game(extra);
  return {
    ...base,
    id: `g${number}`,
    status: "confirmed",
    placement: { matchId: "m1", number, blueSlot: "a" },
    players: base.players.map((item) => ({ ...item, publicId: item.name.toLowerCase() })),
  };
};
const played = (extra: Partial<TournamentMatch> = {}) =>
  match("m1", { status: "finished", scoreA: 2, scoreB: 0, ...extra });
const ALL = [confirmed(1), confirmed(2)];
const award = (
  games: ReceivedGame[],
  {
    isFinal = true,
    matches = [played()],
    entries = [HALCONES, NEBULA],
    mode = "2v2" as "1v1" | "2v2",
  } = {},
) => tournamentBadges({ mode }, games, matches, entries, isFinal);
const who = (awards: BadgeAward[], badge: string) =>
  awards.filter((item) => item.badge === badge).map(({ publicId }) => publicId);

describe("tournamentBadges", () => {
  it("gives the MVP and the top scorer with their numbers and team", () => {
    const awards = award(ALL);
    // Caro hace 600 puntos por partida y pierde: el MVP del torneo no depende de ganar
    expect(awards.find(({ badge }) => badge === "mvp")).toEqual({
      publicId: "caro",
      badge: "mvp",
      teamName: "Nébula",
      value: 600,
    });
    expect(awards.find(({ badge }) => badge === "top_scorer")).toMatchObject({
      publicId: "ana",
      teamName: "Halcones",
      value: 4,
    });
  });

  it("gives the wall to whoever saves most", () => {
    expect(award(ALL).find(({ badge }) => badge === "wall")).toMatchObject({
      publicId: "caro",
      value: 10,
    });
  });

  it("gives a hat-trick for three goals in one game, not across several", () => {
    expect(who(award(ALL), "hat_trick")).toEqual([]);
    const big = confirmed(2);
    big.players = big.players.map((item) => (item.name === "Beto" ? { ...item, goals: 4 } : item));
    const awards = award([confirmed(1), big], { isFinal: false });
    expect(awards.filter(({ badge }) => badge === "hat_trick")).toEqual([
      { publicId: "beto", badge: "hat_trick", teamName: "Halcones", value: 4 },
    ]);
  });

  it("waits for the last replays before the ones only one person gets", () => {
    const awards = award(ALL, { isFinal: false });
    expect(["mvp", "top_scorer", "wall"].flatMap((badge) => who(awards, badge))).toEqual([]);
    expect(who(awards, "hatchling")).toEqual(["ana", "beto", "caro", "dani"]);
  });

  it("gives the black box only with every game of the team", () => {
    expect(who(award(ALL), "black_box")).toHaveLength(4);
    expect(who(award([confirmed(1)]), "black_box")).toEqual([]);
    expect(who(award([confirmed(1)]), "mvp")).toEqual([]);
  });

  it("leaves out who did not play a single series or was disqualified", () => {
    expect(award(ALL.slice(0, 0), { matches: [played({ isForfeit: true })] })).toEqual([]);
    const out = { ...NEBULA, disqualifiedAt: "2027-03-06T20:00:00.000Z" } as TournamentEntry;
    const awards = award(ALL, { entries: [HALCONES, out] });
    expect(awards.some(({ publicId }) => publicId === "caro")).toBe(false);
    expect(who(awards, "mvp")).toEqual(["ana"]);
  });

  it("counts a substitute only once they show up in a game", () => {
    const team = entry("halcones", "Halcones", ["Ana", "Beto"]);
    const bench = {
      ...team,
      players: [
        ...team.players,
        { ...team.players[0]!, publicId: "eva", displayName: "Eva", isStarter: false },
      ],
    } as TournamentEntry;
    expect(who(award(ALL, { entries: [bench, NEBULA] }), "hatchling")).not.toContain("eva");
  });

  it("does not repeat the player's name as a team in 1v1", () => {
    expect(award(ALL, { mode: "1v1" }).every(({ teamName }) => teamName === null)).toBe(true);
  });
});

describe("isReplayWindowOver", () => {
  it("gives a day from the end of the tournament", () => {
    const finishedAt = "2027-03-07T21:00:00.000Z";
    expect(isReplayWindowOver({ finishedAt }, new Date("2027-03-08T20:59:00Z"))).toBe(false);
    expect(isReplayWindowOver({ finishedAt }, new Date("2027-03-08T21:00:00Z"))).toBe(true);
    expect(isReplayWindowOver({ finishedAt: null }, new Date())).toBe(false);
  });
});
