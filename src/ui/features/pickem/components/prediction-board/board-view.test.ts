import { describe, expect, it } from "vitest";
import type { PlaySeries } from "@/application/pickem/play";
import type { PlayerPick } from "@/domain/pickem/player";
import { pickState, splitBoard } from "./board-view";

const now = new Date("2026-12-10T12:00:00Z");

const series = (overrides: Partial<PlaySeries>): PlaySeries => ({
  id: "s1",
  side: "upper",
  round: 1,
  bestOf: 5,
  startsAt: "2026-12-11T17:00:00Z",
  status: "pending",
  scoreA: null,
  scoreB: null,
  winnerId: null,
  teamAId: "alpha",
  teamBId: "beta",
  record: null,
  ...overrides,
});

const pick: PlayerPick = {
  seriesId: "s1",
  winnerId: "alpha",
  scoreA: 3,
  scoreB: 1,
  points: null,
};

describe("pickState", () => {
  it("tells apart open series with and without a pick", () => {
    expect(pickState(series({}), undefined, now)).toBe("missing");
    expect(pickState(series({}), pick, now)).toBe("picked");
  });

  it("describes closed series", () => {
    const finished = series({ status: "finished", winnerId: "alpha" });

    expect(pickState(finished, pick, now)).toBe("hit");
    expect(pickState(finished, { winnerId: "beta" }, now)).toBe("miss");
    expect(pickState(finished, undefined, now)).toBe("skipped");
    expect(pickState(series({ status: "live" }), pick, now)).toBe("waiting");
  });
});

describe("splitBoard", () => {
  it("puts the series still missing a pick first and the live ones on top of the closed", () => {
    const list = [
      series({ id: "s1", startsAt: "2026-12-11T15:00:00Z" }),
      series({ id: "late", startsAt: "2026-12-11T19:00:00Z" }),
      series({ id: "old", status: "finished", startsAt: "2026-12-09T17:00:00Z" }),
      series({ id: "recent", status: "finished", startsAt: "2026-12-10T09:00:00Z" }),
      series({ id: "now", status: "live", startsAt: "2026-12-10T11:00:00Z" }),
    ];

    const { open, closed } = splitBoard(list, new Map([["s1", pick]]), now);

    expect(open.map((item) => item.id)).toEqual(["late", "s1"]);
    expect(closed.map((item) => item.id)).toEqual(["now", "recent", "old"]);
  });
});
