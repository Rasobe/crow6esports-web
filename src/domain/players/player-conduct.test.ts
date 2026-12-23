import { describe, expect, it } from "vitest";
import { conductIncidents, type PlayerEntryRecord } from "./player-conduct";

const entry = (overrides: Partial<PlayerEntryRecord> = {}): PlayerEntryRecord => ({
  tournament: {
    slug: "copa",
    name: "Copa",
    status: "finished",
    startsAt: "2026-12-10T17:00:00Z",
  },
  entryName: "Nova",
  status: "accepted",
  checkedInAt: "2026-12-10T16:30:00Z",
  disqualifiedAt: null,
  ...overrides,
});

describe("conductIncidents", () => {
  it("finds nothing in a tournament played normally", () => {
    expect(conductIncidents([entry()], [])).toEqual([]);
  });

  it("counts a missing check-in only once the tournament has started, and if they had a place", () => {
    const missing = entry({ checkedInAt: null });
    expect(conductIncidents([missing], [])).toMatchObject([
      { kind: "no_check_in", at: "2026-12-10T17:00:00Z" },
    ]);
    const open = { ...missing.tournament, status: "check_in" as const };
    expect(conductIncidents([{ ...missing, tournament: open }], [])).toEqual([]);
    expect(conductIncidents([{ ...missing, status: "waitlisted" }], [])).toEqual([]);
  });

  it("puts disqualifications and mutes together, latest first", () => {
    const mute = {
      tournament: { slug: "liga", name: "Liga" },
      reason: "Insultos",
      mutedAt: "2026-12-12T18:00:00Z",
    };
    const out = entry({ checkedInAt: null, disqualifiedAt: "2026-12-10T18:00:00Z" });
    expect(conductIncidents([out], [mute]).map(({ kind }) => kind)).toEqual([
      "muted",
      "disqualified",
    ]);
  });
});
