import { describe, expect, it, vi } from "vitest";
import type { RankReviewRepository } from "@/domain/players/rank-review.repository";
import { createRankReviewHandler } from "./rank-review-handler";

const ORIGIN = "https://crow6esports.com";
const USER = "8b0c4a3e-2f7d-4c1a-9a51-3c2e1f0d9b77";

const post = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/admin/reviews`, {
    method: "POST",
    headers: { origin, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });

function setup(outcome: "saved" | "stale" | "tracker_taken" = "saved") {
  const repository: RankReviewRepository = {
    listPending: vi.fn(),
    decide: vi.fn().mockResolvedValue(outcome),
    revoke: vi.fn().mockResolvedValue({ userId: USER }),
    markReminded: vi.fn(),
  };
  const outbox = {
    deliver: vi.fn(),
    notifyUser: vi.fn().mockResolvedValue(undefined),
    withdraw: vi.fn(),
  };
  const handle = createRankReviewHandler({
    getRepository: () => repository,
    getOutbox: () => outbox,
    now: () => new Date("2026-12-20T12:00:00Z"),
  });
  return { repository, outbox, handle };
}

const location = (response: Response) => response.headers.get("Location");
const fields = { userId: USER, submittedAt: "2026-12-19T10:00:00+00:00", verdict: "verified" };

describe("rank review handler", () => {
  it("verifies with the email of the session, never one from the form", async () => {
    const { repository, outbox, handle } = setup();
    const response = await handle(post({ ...fields, reviewer: "evil@x.com" }), "boss@crow6.com");
    expect(location(response)).toBe("/admin/reviews?done=verified");
    expect(repository.decide).toHaveBeenCalledWith(
      USER,
      fields.submittedAt,
      { verdict: "verified" },
      "boss@crow6.com",
    );
    expect(outbox.notifyUser).toHaveBeenCalledWith(
      USER,
      expect.objectContaining({ kind: "rank_verified", linkPath: "/account" }),
    );
  });

  it("sends back what went wrong", async () => {
    const { handle } = setup("stale");
    expect(location(await handle(post(fields), "a@b.c"))).toBe("/admin/reviews?error=stale");
    expect(location(await handle(post({ ...fields, userId: "nope" }), "a@b.c"))).toBe(
      "/admin/reviews?error=invalid",
    );
    expect(
      location(await handle(post({ ...fields, verdict: "rejected", reason: "" }), "a@b.c")),
    ).toBe("/admin/reviews?error=reason_required");
  });

  it("tells the staff when the tracker is already verified on another profile", async () => {
    const { handle } = setup("tracker_taken");
    expect(location(await handle(post(fields), "a@b.c"))).toBe(
      "/admin/reviews?error=tracker_taken",
    );
  });

  it("revokes another profile's verification with a reason", async () => {
    const { repository, outbox, handle } = setup();
    const revoke = { action: "revoke", publicId: "ab12cd34ef", reason: "Tracker de otro" };
    expect(location(await handle(post(revoke), "boss@crow6.com"))).toBe(
      "/admin/reviews?done=revoked",
    );
    expect(repository.revoke).toHaveBeenCalledWith(
      "ab12cd34ef",
      "Tracker de otro",
      "boss@crow6.com",
    );
    expect(outbox.notifyUser).toHaveBeenCalledWith(
      USER,
      expect.objectContaining({
        kind: "rank_rejected",
        key: "rank_revoked:2026-12-20T12:00:00.000Z",
      }),
    );
    expect(location(await handle(post({ ...revoke, reason: "" }), "a@b.c"))).toBe(
      "/admin/reviews?error=reason_required",
    );
  });

  it("refuses other origins and requests without a staff session", async () => {
    const { handle } = setup();
    expect((await handle(post(fields, "https://evil.example"), "a@b.c")).status).toBe(403);
    expect((await handle(post(fields), undefined)).status).toBe(403);
  });
});
