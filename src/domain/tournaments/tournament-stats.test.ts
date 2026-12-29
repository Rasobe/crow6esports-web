import { describe, expect, it } from "vitest";
import type { ReceivedGame } from "./received-game";
import { game, HALCONES, match, NEBULA, player } from "./received-game.fixtures";
import { tournamentStats } from "./tournament-stats";

const confirmed = (number: number, extra: Partial<ReceivedGame> = {}): ReceivedGame => {
  const base = game(extra);
  return {
    ...base,
    id: `g${number}`,
    status: "confirmed",
    placement: { matchId: "m1", number, blueSlot: "a", ...extra.placement },
    players: base.players.map((item) => ({ ...item, publicId: item.name.toLowerCase() })),
  };
};
const stats = (...games: ReceivedGame[]) =>
  tournamentStats(games, [match("m1")], [HALCONES, NEBULA]);
const leader = (result: ReturnType<typeof stats>, stat: string) =>
  result?.leaders.find((item) => item.stat === stat);

describe("tournamentStats", () => {
  it("adds up each player and names the best at each thing", () => {
    const result = stats(confirmed(1), confirmed(2));
    expect(result?.games).toBe(2);
    expect(result?.players.map(({ name, goals, games }) => [name, goals, games])).toEqual([
      ["Ana", 4, 2],
      ["Caro", 2, 2],
      ["Beto", 2, 2],
      ["Dani", 0, 2],
    ]);
    expect(leader(result, "goals")).toMatchObject({ value: 4, players: [{ name: "Ana" }] });
    expect(leader(result, "saves")).toMatchObject({ value: 10, players: [{ name: "Caro" }] });
    expect(leader(result, "mvps")).toMatchObject({ value: 2, players: [{ name: "Ana" }] });
  });

  it("keeps the team of each player when they change colour", () => {
    const turned = confirmed(2, { placement: { matchId: "m1", number: 2, blueSlot: "b" } });
    const swapped = {
      ...turned,
      winner: "orange" as const,
      players: turned.players.map((item) => ({
        ...item,
        side: item.side === "blue" ? ("orange" as const) : ("blue" as const),
      })),
    };
    const ana = stats(confirmed(1), swapped)?.players.find(({ name }) => name === "Ana");
    expect(ana).toMatchObject({ entryId: "halcones", games: 2, goals: 4, mvps: 2 });
  });

  it("puts first who did the same in fewer games, and shares a real tie", () => {
    const only = (name: string, goals: number) =>
      game().players.map((item) => ({ ...item, goals: item.name === name ? goals : 0 }));
    const fewer = stats(
      confirmed(1, { players: only("Ana", 2) }),
      confirmed(2, { players: only("Nadie", 0) }),
      confirmed(3, {
        players: [player(0, "blue", "Beto", { goals: 2 }), player(1, "orange", "Dani")],
      }),
    );
    // Los dos llevan 2 goles: Ana en 2 partidas y Beto en 3
    expect(leader(fewer, "goals")?.players.map(({ name }) => name)).toEqual(["Ana"]);

    const tie = stats(
      confirmed(1, {
        players: [
          player(0, "blue", "Ana", { saves: 3 }),
          player(1, "orange", "Caro", { saves: 3 }),
        ],
      }),
    );
    expect(leader(tie, "saves")?.players).toHaveLength(2);
    expect(leader(tie, "goals")).toBeUndefined();
  });

  it("says nothing without confirmed games of a known series", () => {
    expect(stats()).toBeNull();
    expect(stats(game())).toBeNull();
    expect(tournamentStats([confirmed(1)], [], [HALCONES, NEBULA])).toBeNull();
  });

  it("keeps who is not on the website under the name of the game", () => {
    const guest = confirmed(1);
    guest.players = [{ ...guest.players[0]!, name: "Invitado", publicId: null }];
    expect(stats(guest)?.players).toMatchObject([{ name: "Invitado", publicId: null }]);
  });
});
