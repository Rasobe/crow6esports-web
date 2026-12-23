import { describe, expect, it } from "vitest";
import { OFF_AIR } from "@/domain/tournaments/broadcast";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { seriesQueues } from "@/ui/features/tournaments/lib/series-queues";
import { screenSlots, selectedSeriesId } from "./broadcast-desk";

const match = (id: string, extra: Partial<TournamentMatch> = {}): TournamentMatch =>
  ({
    id,
    bestOf: 3,
    status: "pending",
    teamAId: "x",
    teamBId: "y",
    scoreA: null,
    scoreB: null,
    ...extra,
  }) as TournamentMatch;

const matches = [
  match("live"),
  match("next"),
  match("waiting", { teamBId: null }),
  match("done", { status: "finished", scoreA: 2, scoreB: 0 }),
  match("bye", { status: "finished", teamBId: null }),
];
const numbers = new Map(matches.map((item, index) => [item.id, index + 1]));
const broadcast = {
  state: { ...OFF_AIR, matchId: "next" },
  liveGames: new Map([["live", ["a" as const]]]),
};

describe("seriesQueues", () => {
  it("splits the series into in play, up next and finished, without byes", () => {
    const queues = seriesQueues(matches, numbers, broadcast);
    expect(queues.live.map(({ match }) => match.id)).toEqual(["live"]);
    expect(queues.next.map(({ match }) => match.id)).toEqual(["next"]);
    expect(queues.finished.map(({ match }) => match.id)).toEqual(["done"]);
    expect(queues.live[0]).toMatchObject({ scoreA: 1, scoreB: 0, isOnAir: false });
    expect(queues.next[0]?.isOnAir).toBe(true);
  });
});

describe("selectedSeriesId", () => {
  const queues = seriesQueues(matches, numbers, broadcast);

  it("prefers the requested series, then the one on air, then the first in play", () => {
    expect(selectedSeriesId("done", queues, "next")).toBe("done");
    expect(selectedSeriesId("unknown", queues, "next")).toBe("next");
    expect(selectedSeriesId(null, queues, null)).toBe("live");
  });
});

describe("screenSlots", () => {
  it("puts team B on the left when the sides are swapped", () => {
    expect(screenSlots(false)).toEqual({ left: "a", right: "b" });
    expect(screenSlots(true)).toEqual({ left: "b", right: "a" });
  });
});
