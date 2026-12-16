import { describe, expect, it, vi } from "vitest";
import type { PendingReview } from "@/domain/players/rank-review";
import type { RankReviewRepository } from "@/domain/players/rank-review.repository";
import { decideRankReview, remindOverdueReviews, revokeRankVerification } from "./rank-reviews";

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
  sharedWith: [],
});

function repositoryWith(
  reviews: PendingReview[] = [],
  outcome: "saved" | "stale" | "tracker_taken" = "saved",
): RankReviewRepository {
  return {
    listPending: vi.fn().mockResolvedValue(reviews),
    decide: vi.fn().mockResolvedValue(outcome),
    revoke: vi.fn().mockResolvedValue({ userId: "u9" }),
    markReminded: vi.fn().mockResolvedValue(undefined),
  };
}

const input = {
  userId: "u1",
  submittedAt: "2026-12-19T10:00:00Z",
  verdict: "verified",
  reason: "",
};
const outbox = () => ({
  deliver: vi.fn(),
  notifyUser: vi.fn().mockResolvedValue(undefined),
  withdraw: vi.fn(),
});
const depsWith = (repository: RankReviewRepository, box = outbox()) => ({
  repository,
  outbox: box,
  accountPath: "/account",
});

describe("decideRankReview", () => {
  it("verifies and tells the player in the bell", async () => {
    const repository = repositoryWith();
    const box = outbox();
    const result = await decideRankReview(depsWith(repository, box), input, "boss@crow6.com");
    expect(result).toEqual({ ok: true, notified: true });
    expect(repository.decide).toHaveBeenCalledWith(
      "u1",
      "2026-12-19T10:00:00Z",
      { verdict: "verified" },
      "boss@crow6.com",
    );
    expect(box.notifyUser).toHaveBeenCalledWith("u1", {
      key: "rank:2026-12-19T10:00:00Z",
      kind: "rank_verified",
      data: {},
      linkPath: "/account",
    });
  });

  it("needs a reason to reject, and keeps it trimmed", async () => {
    const repository = repositoryWith();
    const deps = depsWith(repository);
    expect(
      await decideRankReview(deps, { ...input, verdict: "rejected", reason: "  " }, "a"),
    ).toEqual({
      ok: false,
      error: "reason_required",
    });
    expect(
      await decideRankReview(deps, { ...input, verdict: "rejected", reason: " MMR falso " }, "a"),
    ).toEqual({ ok: true, notified: true });
    expect(repository.decide).toHaveBeenCalledWith(
      "u1",
      input.submittedAt,
      { verdict: "rejected", reason: "MMR falso" },
      "a",
    );
  });

  it("refuses unknown verdicts and reviews that changed meanwhile", async () => {
    const deps = depsWith(repositoryWith([], "stale"));
    expect(await decideRankReview(deps, { ...input, verdict: "maybe" }, "a")).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await decideRankReview(deps, input, "a")).toEqual({ ok: false, error: "stale" });
  });

  it("refuses to verify a tracker that another profile already has verified", async () => {
    const deps = depsWith(repositoryWith([], "tracker_taken"));
    expect(await decideRankReview(deps, input, "a")).toEqual({
      ok: false,
      error: "tracker_taken",
    });
  });

  it("keeps the decision when the notification fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const box = {
      deliver: vi.fn(),
      notifyUser: vi.fn().mockRejectedValue(new Error("down")),
      withdraw: vi.fn(),
    };
    const result = await decideRankReview(depsWith(repositoryWith(), box), input, "a");
    expect(result).toEqual({ ok: true, notified: false });
  });
});

describe("revokeRankVerification", () => {
  it("needs a reason, revokes and tells the player as a rejection", async () => {
    const repository = repositoryWith();
    const box = outbox();
    const deps = depsWith(repository, box);
    expect(
      await revokeRankVerification(deps, { publicId: "pub0000001", reason: " " }, "a", NOW),
    ).toEqual({ ok: false, error: "reason_required" });
    expect(
      await revokeRankVerification(
        deps,
        { publicId: "pub0000001", reason: " Tracker de otro " },
        "boss@crow6.com",
        NOW,
      ),
    ).toEqual({ ok: true, notified: true });
    expect(repository.revoke).toHaveBeenCalledWith(
      "pub0000001",
      "Tracker de otro",
      "boss@crow6.com",
    );
    expect(box.notifyUser).toHaveBeenCalledWith(
      "u9",
      expect.objectContaining({ kind: "rank_rejected", key: `rank_revoked:${NOW.toISOString()}` }),
    );
  });

  it("says stale when the profile was no longer verified", async () => {
    const repository = repositoryWith();
    vi.mocked(repository.revoke).mockResolvedValue(null);
    expect(
      await revokeRankVerification(
        depsWith(repository),
        { publicId: "p", reason: "motivo" },
        "a",
        NOW,
      ),
    ).toEqual({ ok: false, error: "stale" });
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
