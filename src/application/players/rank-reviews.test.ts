import { describe, expect, it, vi } from "vitest";
import type { PendingReview } from "@/domain/players/rank-review";
import type { RankReviewRepository } from "@/domain/players/rank-review.repository";
import { decideRankReview, remindOverdueReviews } from "./rank-reviews";

const NOW = new Date("2026-12-20T12:00:00Z");

const pending = (
  userId: string,
  submittedAt: string,
  remindedAt: string | null = null,
): PendingReview => ({
  userId,
  publicId: `${userId}pub00`,
  displayName: userId,
  avatarUrl: null,
  trackerUrl: "https://tracker.gg/rocket-league/profile/epic/x",
  ranks: [],
  submittedAt,
  remindedAt,
});

function repositoryWith(reviews: PendingReview[] = [], decided = true): RankReviewRepository {
  return {
    listPending: vi.fn().mockResolvedValue(reviews),
    decide: vi.fn().mockResolvedValue(decided),
    markReminded: vi.fn().mockResolvedValue(undefined),
    discordIdOf: vi.fn().mockResolvedValue("123456789"),
  };
}

const input = {
  userId: "u1",
  submittedAt: "2026-12-19T10:00:00Z",
  verdict: "verified",
  reason: "",
};
const message = (decision: { verdict: string }) => `msg:${decision.verdict}`;

describe("decideRankReview", () => {
  it("verifies and mentions the player on Discord", async () => {
    const repository = repositoryWith();
    const notifier = { publish: vi.fn().mockResolvedValue(undefined) };
    const result = await decideRankReview(
      { repository, notifier, message },
      input,
      "boss@crow6.com",
    );
    expect(result).toEqual({ ok: true, notified: true });
    expect(repository.decide).toHaveBeenCalledWith(
      "u1",
      "2026-12-19T10:00:00Z",
      { verdict: "verified" },
      "boss@crow6.com",
    );
    expect(notifier.publish).toHaveBeenCalledWith("msg:verified", ["123456789"]);
  });

  it("needs a reason to reject, and keeps it trimmed", async () => {
    const repository = repositoryWith();
    const deps = { repository, notifier: null, message };
    expect(
      await decideRankReview(deps, { ...input, verdict: "rejected", reason: "  " }, "a"),
    ).toEqual({
      ok: false,
      error: "reason_required",
    });
    expect(
      await decideRankReview(deps, { ...input, verdict: "rejected", reason: " MMR falso " }, "a"),
    ).toEqual({ ok: true, notified: false });
    expect(repository.decide).toHaveBeenCalledWith(
      "u1",
      input.submittedAt,
      { verdict: "rejected", reason: "MMR falso" },
      "a",
    );
  });

  it("refuses unknown verdicts and reviews that changed meanwhile", async () => {
    const deps = { repository: repositoryWith([], false), notifier: null, message };
    expect(await decideRankReview(deps, { ...input, verdict: "maybe" }, "a")).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await decideRankReview(deps, input, "a")).toEqual({ ok: false, error: "stale" });
  });

  it("keeps the decision when Discord fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const notifier = { publish: vi.fn().mockRejectedValue(new Error("down")) };
    const result = await decideRankReview(
      { repository: repositoryWith(), notifier, message },
      input,
      "a",
    );
    expect(result).toEqual({ ok: true, notified: false });
  });
});

describe("remindOverdueReviews", () => {
  it("reminds the staff of the overdue ones and marks them", async () => {
    const repository = repositoryWith([
      pending("old", "2026-12-17T10:00:00Z"),
      pending("new", "2026-12-19T10:00:00Z"),
      pending("nagged", "2026-12-15T10:00:00Z", "2026-12-20T06:00:00Z"),
    ]);
    const notify = vi.fn().mockResolvedValue(undefined);
    expect(await remindOverdueReviews({ repository, notify }, NOW)).toEqual({ reminded: 1 });
    expect(notify).toHaveBeenCalledWith([expect.objectContaining({ userId: "old" })]);
    expect(repository.markReminded).toHaveBeenCalledWith(["old"], NOW);
  });

  it("does nothing without overdue reviews or a staff channel", async () => {
    const repository = repositoryWith([pending("new", "2026-12-19T10:00:00Z")]);
    const notify = vi.fn();
    expect(await remindOverdueReviews({ repository, notify }, NOW)).toEqual({ reminded: 0 });
    expect(await remindOverdueReviews({ repository, notify: null }, NOW)).toEqual({ reminded: 0 });
    expect(notify).not.toHaveBeenCalled();
    expect(repository.markReminded).not.toHaveBeenCalled();
  });
});
