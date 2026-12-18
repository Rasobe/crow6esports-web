import { describe, expect, it } from "vitest";
import type { TournamentStatus } from "./tournament";
import { trophiesOf } from "./trophies";

const item = (
  slug: string,
  place: number | null,
  startsAt: string,
  status: TournamentStatus = "finished",
) => ({
  slug,
  status,
  startsAt,
  record: place === null ? null : { entryId: slug, place, placeTo: place, wins: 1, losses: 0 },
});

describe("trophiesOf", () => {
  it("keeps the podiums of finished tournaments, titles first and then the newest", () => {
    const trophies = trophiesOf([
      item("bronze", 3, "2027-03-01T18:00:00Z"),
      item("old-title", 1, "2027-01-01T18:00:00Z"),
      item("silver", 2, "2027-02-01T18:00:00Z"),
      item("new-title", 1, "2027-04-01T18:00:00Z"),
      item("fifth", 5, "2027-05-01T18:00:00Z"),
    ]);

    expect(trophies.map(({ slug }) => slug)).toEqual([
      "new-title",
      "old-title",
      "bronze",
      "silver",
    ]);
  });

  it("leaves out live tournaments and those whose results could not be read", () => {
    expect(
      trophiesOf([
        item("live", 1, "2027-04-01T18:00:00Z", "live"),
        item("unknown", null, "2027-04-01T18:00:00Z"),
      ]),
    ).toEqual([]);
  });
});
