import { MMR_CUTOFFS } from "@config/rl-ranks";
import { describe, expect, it, vi } from "vitest";
import type { PlayerAdminRepository } from "@/domain/players/player-admin.repository";
import {
  deletePlayer,
  editPlayerProfile,
  editPlayerRanks,
  setPlayerReview,
  toPlayerSearch,
} from "./player-admin";

const repository = (overrides: Partial<PlayerAdminRepository> = {}) =>
  ({
    search: vi.fn(),
    get: vi.fn(),
    updateProfile: vi.fn().mockResolvedValue("saved"),
    updateRanks: vi.fn().mockResolvedValue("saved"),
    setReview: vi.fn().mockResolvedValue("saved"),
    ...overrides,
  }) satisfies PlayerAdminRepository;

const outbox = () => ({
  deliver: vi.fn(),
  notifyUser: vi.fn().mockResolvedValue(undefined),
  withdraw: vi.fn(),
});
const STAFF = "ref@crow6.com";
const NOW = new Date("2026-12-17T12:00:00Z");

describe("toPlayerSearch", () => {
  it("cleans what comes in the URL", () => {
    expect(toPlayerSearch({ q: "  ana ", status: "verified", page: "3" })).toMatchObject({
      query: "ana",
      status: "verified",
      page: 3,
    });
    expect(toPlayerSearch({ q: null, status: "hacked", page: "-2" })).toMatchObject({
      query: "",
      status: "all",
      page: 1,
    });
  });
});

describe("editPlayerProfile", () => {
  it("saves a clean profile with who changed it", async () => {
    const players = repository();
    expect(
      await editPlayerProfile(players, "u1", { displayName: " Ana ", trackerUrl: "" }, STAFF),
    ).toEqual({ ok: true });
    expect(players.updateProfile).toHaveBeenCalledWith(
      "u1",
      { displayName: "Ana", trackerUrl: null },
      STAFF,
    );
  });

  it("does not save invalid data", async () => {
    const players = repository();
    expect(
      await editPlayerProfile(players, "u1", { displayName: "Ana", trackerUrl: "nope" }, STAFF),
    ).toEqual({ ok: false, error: "invalid_tracker" });
    expect(players.updateProfile).not.toHaveBeenCalled();
  });
});

describe("editPlayerRanks", () => {
  it("saves the ranks and verifies them when the box is ticked", async () => {
    const players = repository();
    const fields = { rank_2v2: "champion_1", mmr_2v2: "1200", verify: "on" };
    expect(await editPlayerRanks(players, "u1", fields, MMR_CUTOFFS, STAFF)).toEqual({ ok: true });
    expect(players.updateRanks).toHaveBeenCalledWith(
      "u1",
      [{ playlist: "2v2", rank: "champion_1", mmr: 1200 }],
      true,
      STAFF,
    );
  });

  it("passes on a tracker already verified elsewhere", async () => {
    const players = repository({ updateRanks: vi.fn().mockResolvedValue("tracker_taken") });
    expect(
      await editPlayerRanks(players, "u1", { rank_1v1: "gold_1" }, MMR_CUTOFFS, STAFF),
    ).toEqual({ ok: false, error: "tracker_taken" });
  });

  it("rejects invalid ranks", async () => {
    const players = repository();
    expect(await editPlayerRanks(players, "u1", { mmr_1v1: "abc" }, MMR_CUTOFFS, STAFF)).toEqual({
      ok: false,
      error: "invalid_ranks",
    });
  });
});

describe("setPlayerReview", () => {
  it("verifies and tells the player", async () => {
    const players = repository();
    const notices = outbox();
    const deps = { repository: players, outbox: notices, accountPath: "/account" };
    expect(
      await setPlayerReview(deps, "u1", { status: "verified", reason: "x" }, STAFF, NOW),
    ).toEqual({ ok: true });
    expect(players.setReview).toHaveBeenCalledWith("u1", "verified", null, STAFF);
    expect(notices.notifyUser).toHaveBeenCalledWith(
      "u1",
      expect.objectContaining({ kind: "rank_verified", linkPath: "/account" }),
    );
  });

  it("needs a reason to reject, and does not notify a return to pending", async () => {
    const notices = outbox();
    const deps = { repository: repository(), outbox: notices, accountPath: "/account" };
    expect(
      await setPlayerReview(deps, "u1", { status: "rejected", reason: "" }, STAFF, NOW),
    ).toEqual({ ok: false, error: "reason_required" });
    expect(
      await setPlayerReview(deps, "u1", { status: "pending", reason: "" }, STAFF, NOW),
    ).toEqual({ ok: true });
    expect(notices.notifyUser).not.toHaveBeenCalled();
  });

  it("keeps the change when the notice fails", async () => {
    const notices = { ...outbox(), notifyUser: vi.fn().mockRejectedValue(new Error("down")) };
    vi.spyOn(console, "error").mockImplementation(() => {});
    const deps = { repository: repository(), outbox: notices, accountPath: "/account" };
    expect(
      await setPlayerReview(deps, "u1", { status: "rejected", reason: "Falso" }, STAFF, NOW),
    ).toEqual({ ok: true });
  });
});

describe("deletePlayer", () => {
  it("only lets the superadmin delete an account", async () => {
    const remover = { deleteAccount: vi.fn().mockResolvedValue(undefined) };
    expect(await deletePlayer(remover, "admin", "u1")).toEqual({ ok: false, error: "forbidden" });
    expect(remover.deleteAccount).not.toHaveBeenCalled();
    expect(await deletePlayer(remover, "superadmin", "u1")).toEqual({ ok: true });
    expect(remover.deleteAccount).toHaveBeenCalledWith("u1");
  });
});
