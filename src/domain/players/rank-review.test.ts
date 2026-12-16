import { describe, expect, it } from "vitest";
import { daysWaiting, isRankReviewStatus, reviewsToRemind, verifiedSharer } from "./rank-review";
import { parseMmr } from "./rl-profile";

const NOW = new Date("2026-12-20T12:00:00Z");

describe("reviewsToRemind", () => {
  it("picks reviews waiting 2 days or more, at most once a day", () => {
    const due = reviewsToRemind(
      [
        { userId: "fresh", submittedAt: "2026-12-19T12:00:00Z", remindedAt: null },
        { userId: "two_days", submittedAt: "2026-12-18T12:00:00Z", remindedAt: null },
        {
          userId: "reminded_today",
          submittedAt: "2026-12-10T12:00:00Z",
          remindedAt: "2026-12-20T01:00:00Z",
        },
        {
          userId: "reminded_yesterday",
          submittedAt: "2026-12-10T12:00:00Z",
          remindedAt: "2026-12-19T11:00:00Z",
        },
      ],
      NOW,
    );
    expect(due).toEqual(["two_days", "reminded_yesterday"]);
  });
});

describe("daysWaiting", () => {
  it("counts whole days and never goes below zero", () => {
    expect(daysWaiting("2026-12-17T13:00:00Z", NOW)).toBe(2);
    expect(daysWaiting("2026-12-21T00:00:00Z", NOW)).toBe(0);
  });
});

describe("isRankReviewStatus", () => {
  it("knows the three statuses", () => {
    expect(isRankReviewStatus("verified")).toBe(true);
    expect(isRankReviewStatus("approved")).toBe(false);
    expect(isRankReviewStatus(null)).toBe(false);
  });
});

describe("parseMmr", () => {
  it("accepts whole numbers from 0 to 3000", () => {
    expect(parseMmr(" 1900 ")).toBe(1900);
    expect(parseMmr("0")).toBe(0);
    expect(parseMmr("3000")).toBe(3000);
    for (const raw of ["", "3001", "-1", "1.5", "1e3", "abc"]) expect(parseMmr(raw)).toBeNull();
  });
});

describe("verifiedSharer", () => {
  it("finds the profile that already has the tracker verified", () => {
    const sharer = (publicId: string, status: "pending" | "verified" | "rejected" | null) => ({
      publicId,
      displayName: publicId,
      status,
    });
    expect(verifiedSharer({ sharedWith: [] })).toBeNull();
    expect(verifiedSharer({ sharedWith: [sharer("a", "pending"), sharer("b", null)] })).toBeNull();
    expect(
      verifiedSharer({ sharedWith: [sharer("a", "rejected"), sharer("b", "verified")] })?.publicId,
    ).toBe("b");
  });
});
