import { describe, expect, it, vi } from "vitest";
import { game, HALCONES, match, NEBULA } from "@/domain/tournaments/received-game.fixtures";
import type { Tournament } from "@/domain/tournaments/tournament";
import { awardBadges, type AwardBadgesDeps } from "./award-badges";

const NOW = new Date("2027-03-10T12:00:00Z");
const tournament = (id: string, extra: Partial<Tournament> = {}) =>
  ({
    id,
    slug: id,
    mode: "2v2",
    status: "finished",
    isPrivate: false,
    finishedAt: "2027-03-07T21:00:00Z",
    ...extra,
  }) as Tournament;

function setup(tournaments: Tournament[], closed: string[] = []) {
  const ledger = {
    listClosed: vi.fn().mockResolvedValue(new Set(closed)),
    awardTournament: vi.fn().mockResolvedValue(3),
    awardAccounts: vi.fn().mockResolvedValue(2),
  };
  const deps = {
    tournaments: {
      listPublic: async () => tournaments,
      listEntries: vi.fn().mockResolvedValue([HALCONES, NEBULA]),
      listMatches: async () => [match("m1", { status: "finished", scoreA: 1, scoreB: 0 })],
    },
    games: {
      listGames: async () => [
        game({ status: "confirmed", placement: { matchId: "m1", number: 1, blueSlot: "a" } }),
      ],
    },
    ledger,
  } as unknown as AwardBadgesDeps;
  return { deps, ledger };
}

describe("awardBadges", () => {
  it("gives the badges of each finished tournament and closes it after a day", async () => {
    const { deps, ledger } = setup([
      tournament("old"),
      tournament("recent", { finishedAt: "2027-03-10T09:00:00Z" }),
    ]);
    expect(await awardBadges(deps, NOW)).toEqual({ awarded: 8 });
    expect(ledger.awardTournament.mock.calls.map(([id, , isFinal]) => [id, isFinal])).toEqual([
      ["old", true],
      ["recent", false],
    ]);
  });

  it("skips the live, private and already closed ones", async () => {
    const { deps, ledger } = setup(
      [
        tournament("live", { status: "live" }),
        tournament("private", { isPrivate: true }),
        tournament("done"),
      ],
      ["done"],
    );
    expect(await awardBadges(deps, NOW)).toEqual({ awarded: 2 });
    expect(ledger.awardTournament).not.toHaveBeenCalled();
  });

  it("goes on with the rest when one fails, and reports it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps, ledger } = setup([tournament("broken"), tournament("fine")]);
    ledger.awardTournament.mockRejectedValueOnce(new Error("down"));
    await expect(awardBadges(deps, NOW)).rejects.toThrow("broken");
    expect(ledger.awardTournament).toHaveBeenCalledTimes(2);
  });
});
