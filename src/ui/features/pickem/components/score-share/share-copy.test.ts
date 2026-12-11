import { describe, expect, it } from "vitest";
import { shareMood } from "./share-copy";

describe("shareMood", () => {
  it("picks the tone from the score against the AI and the place", () => {
    expect(shareMood({ points: 14, aiPoints: 11, rank: 1 })).toBe("leader");
    expect(shareMood({ points: 12, aiPoints: 11, rank: 2 })).toBe("ahead");
    expect(shareMood({ points: 11, aiPoints: 11, rank: 3 })).toBe("tie");
    expect(shareMood({ points: 6, aiPoints: 11, rank: 4 })).toBe("behind");
    expect(shareMood({ points: 0, aiPoints: 3, rank: 6 })).toBe("starting");
  });

  it("sums up the whole event once it is over", () => {
    expect(shareMood({ points: 30, aiPoints: 25, rank: 2, finished: true })).toBe("final_win");
    expect(shareMood({ points: 25, aiPoints: 25, rank: 4, finished: true })).toBe("final_tie");
    expect(shareMood({ points: 0, aiPoints: 25, rank: 9, finished: true })).toBe("final_lose");
  });
});
