import { describe, expect, it } from "vitest";
import { gameIdentity, gameMvp, isFeedConnected } from "./received-game";
import { game, player } from "./received-game.fixtures";

const submitted = (extra = {}) => ({ guid: "G1", ...game(), ...extra });

describe("gameIdentity", () => {
  it("is the same for a repeated game, whatever the order and the late points", () => {
    const { players } = game();
    const again = players.map((item) => ({ ...item, score: item.score + 7 })).reverse();
    expect(gameIdentity(submitted({ players: again }))).toBe(gameIdentity(submitted()));
  });

  it("tells apart two games of the same lobby", () => {
    expect(gameIdentity(submitted({ goals: { blue: 4, orange: 1 } }))).not.toBe(
      gameIdentity(submitted()),
    );
    expect(gameIdentity(submitted({ guid: "G2" }))).not.toBe(gameIdentity(submitted()));
  });
});

describe("gameMvp", () => {
  it("is the best of the team that wins, even if a rival scored more", () => {
    expect(gameMvp(game())?.name).toBe("Ana");
    expect(gameMvp(game({ players: [player(0, "orange", "Caro")] }))).toBeNull();
  });
});

describe("isFeedConnected", () => {
  const now = new Date("2027-03-06T18:00:00Z");
  const feed = (lastSeenAt: string | null) => ({ createdAt: "2027-03-06T10:00:00Z", lastSeenAt });

  it("holds while the PC keeps saying it is there", () => {
    expect(isFeedConnected(feed("2027-03-06T17:58:00Z"), now)).toBe(true);
    expect(isFeedConnected(feed("2027-03-06T17:57:00Z"), now)).toBe(false);
    expect(isFeedConnected(feed(null), now)).toBe(false);
    expect(isFeedConnected(null, now)).toBe(false);
  });
});
