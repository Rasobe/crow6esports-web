import { describe, expect, it } from "vitest";
import { gameHref, readInboxRequest } from "./game-inbox";

describe("game inbox links", () => {
  it("reads back the game and the series that a link carries", () => {
    const href = gameHref("/live", "m1", "g1", { matchId: "m2", blueSlot: "b" });
    const { searchParams } = new URL(href, "https://crow6esports.com");
    expect(searchParams.get("m")).toBe("m1");
    expect(readInboxRequest(searchParams)).toEqual({
      gameId: "g1",
      as: { matchId: "m2", blueSlot: "b" },
    });
  });

  it("ignores a series without a side", () => {
    expect(readInboxRequest(new URLSearchParams("as=m2:z"))).toEqual({ gameId: null, as: null });
    expect(readInboxRequest(new URLSearchParams())).toEqual({ gameId: null, as: null });
  });
});
