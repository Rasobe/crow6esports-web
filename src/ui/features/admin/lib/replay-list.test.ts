import { describe, expect, it } from "vitest";
import type { ReceivedGame } from "@/domain/tournaments/received-game";
import { countReplays, sortReplays, strangersOf } from "./replay-list";

const replay = (id: string, matchId: string | null, extra: Partial<ReceivedGame> = {}) =>
  ({
    id,
    status: "pending",
    onAirMatchId: matchId,
    placement: null,
    receivedAt: "2027-01-10T18:00:00.000Z",
    ...extra,
  }) as ReceivedGame;
const confirmed = (matchId: string, number: number): Partial<ReceivedGame> => ({
  status: "confirmed",
  placement: { matchId, number, blueSlot: "a" },
});
const replays = [
  replay("old", "m1"),
  replay("new", "m1", { receivedAt: "2027-01-10T18:05:00.000Z" }),
  replay("second", "m1", confirmed("m1", 2)),
  replay("first", "m1", confirmed("m1", 1)),
  // La subieron en el partido 1, pero el staff la pasó al 2
  replay("moved", "m1", confirmed("m2", 1)),
  replay("lost", null, { status: "discarded" }),
];

describe("sortReplays", () => {
  it("agrupa por partido, con las que cuentan en su orden y sin perder las de nadie", () => {
    const numbers = new Map([
      ["m1", 1],
      ["m2", 2],
    ]);
    expect(sortReplays(replays, numbers).map(({ id }) => id)).toEqual([
      "moved",
      "first",
      "second",
      "new",
      "old",
      "lost",
    ]);
  });
});

describe("countReplays", () => {
  it("cuenta cada estado", () => {
    expect(countReplays(replays)).toEqual({ pending: 2, confirmed: 3, discarded: 1 });
    expect(countReplays([])).toEqual({ pending: 0, confirmed: 0, discarded: 0 });
  });
});

describe("strangersOf", () => {
  const players = [
    { name: "Ana", publicId: "ana" },
    { name: "xX_Otro_Xx", publicId: null },
  ] as ReceivedGame["players"];

  it("dice quién falta por reconocer, solo en las que ya cuentan", () => {
    expect(strangersOf(replay("a", "m1", { ...confirmed("m1", 1), players }))).toEqual([
      "xX_Otro_Xx",
    ]);
    expect(strangersOf(replay("b", "m1", { players }))).toEqual([]);
  });
});
