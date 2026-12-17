import { describe, expect, it } from "vitest";
import { privateDataNotice, retentionCutoff } from "./data-retention";

describe("privateDataNotice", () => {
  it("says nothing while the tournament is not finished", () => {
    expect(privateDataNotice({ finishedAt: null, dataPurgedAt: null })).toBeNull();
  });

  it("announces the deletion 60 days after the end", () => {
    expect(
      privateDataNotice({ finishedAt: "2027-01-01T18:00:00.000Z", dataPurgedAt: null }),
    ).toEqual({ kind: "scheduled", on: new Date("2027-03-02T18:00:00.000Z") });
  });

  it("gives the real date once it is deleted", () => {
    expect(
      privateDataNotice({
        finishedAt: "2027-01-01T18:00:00.000Z",
        dataPurgedAt: "2027-03-02T18:15:00.000Z",
      }),
    ).toEqual({ kind: "deleted", on: new Date("2027-03-02T18:15:00.000Z") });
  });
});

describe("retentionCutoff", () => {
  it("is 60 days before now", () => {
    expect(retentionCutoff(new Date("2027-03-02T18:00:00.000Z"))).toEqual(
      new Date("2027-01-01T18:00:00.000Z"),
    );
  });
});
