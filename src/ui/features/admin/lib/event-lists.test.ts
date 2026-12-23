import { describe, expect, it } from "vitest";
import { splitFinished } from "./event-lists";

const item = (name: string, status: string, startsAt: string) => ({ name, status, startsAt });

describe("splitFinished", () => {
  it("puts what is still on first, soonest first, and the latest finished on top", () => {
    const { active, finished } = splitFinished([
      item("spring", "draft", "2027-03-01T17:00:00Z"),
      item("old", "finished", "2026-10-01T17:00:00Z"),
      item("tonight", "live", "2026-12-23T17:00:00Z"),
      item("recent", "finished", "2026-12-20T17:00:00Z"),
    ]);
    expect(active.map(({ name }) => name)).toEqual(["tonight", "spring"]);
    expect(finished.map(({ name }) => name)).toEqual(["recent", "old"]);
  });
});
