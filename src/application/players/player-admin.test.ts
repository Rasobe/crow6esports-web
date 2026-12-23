import { MMR_CUTOFFS } from "@config/rl-ranks";
import { describe, expect, it, vi } from "vitest";
import type { PlayerAdminRepository } from "@/domain/players/player-admin.repository";
import {
  addPlayerNote,
  banPlayer,
  deletePlayer,
  deletePlayerNote,
  editPlayerProfile,
  editPlayerRanks,
  liftPlayerBan,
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
    addNote: vi.fn().mockResolvedValue(undefined),
    deleteNote: vi.fn().mockResolvedValue(true),
    setBan: vi.fn().mockResolvedValue("saved"),
    liftBan: vi.fn().mockResolvedValue("saved"),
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
      playlist: null,
      minMmr: null,
      maxMmr: null,
      sort: "newest",
    });
  });

  it("reads the playlist, the MMR limits and the order", () => {
    expect(
      toPlayerSearch({ playlist: "2v2", min: "1900", max: "9999", sort: "mmr" }),
    ).toMatchObject({ playlist: "2v2", minMmr: 1900, maxMmr: null, sort: "mmr" });
    expect(toPlayerSearch({ playlist: "4v4", sort: "name" })).toMatchObject({
      playlist: null,
      sort: "newest",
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

describe("staff notes", () => {
  it("saves a clean note and refuses an empty one", async () => {
    const players = repository();
    expect(await addPlayerNote(players, "u1", "  No avisó. ", STAFF)).toEqual({ ok: true });
    expect(players.addNote).toHaveBeenCalledWith("u1", "No avisó.", STAFF);
    expect(await addPlayerNote(players, "u1", "  ", STAFF)).toEqual({
      ok: false,
      error: "invalid_note",
    });
  });

  it("lets each one delete their own, and the superadmin any", async () => {
    const players = repository();
    await deletePlayerNote(players, "u1", 7, { email: STAFF, role: "admin" });
    expect(players.deleteNote).toHaveBeenLastCalledWith("u1", 7, STAFF);
    await deletePlayerNote(players, "u1", 7, { email: STAFF, role: "superadmin" });
    expect(players.deleteNote).toHaveBeenLastCalledWith("u1", 7, null);
  });
});

describe("tournament ban", () => {
  const deps = (players = repository(), notices = outbox()) => ({
    repository: players,
    outbox: notices,
    tournamentsPath: "/tournaments",
  });

  it("bans with a reason and tells the player", async () => {
    const all = deps();
    const fields = { reason: " No se presenta ", endsAt: "2027-01-01T22:59:00.000Z" };
    expect(await banPlayer(all, "u1", fields, STAFF, NOW)).toEqual({ ok: true });
    expect(all.repository.setBan).toHaveBeenCalledWith(
      "u1",
      "No se presenta",
      fields.endsAt,
      STAFF,
    );
    expect(all.outbox.notifyUser).toHaveBeenCalledWith(
      "u1",
      expect.objectContaining({ kind: "tournament_ban", data: { message: "No se presenta" } }),
    );
  });

  it("needs a reason and an end in the future", async () => {
    const all = deps();
    expect(await banPlayer(all, "u1", { reason: "", endsAt: null }, STAFF, NOW)).toEqual({
      ok: false,
      error: "invalid_ban_reason",
    });
    expect(
      await banPlayer(all, "u1", { reason: "Trampas", endsAt: NOW.toISOString() }, STAFF, NOW),
    ).toEqual({ ok: false, error: "invalid_ban_end" });
    expect(all.repository.setBan).not.toHaveBeenCalled();
    expect(all.outbox.notifyUser).not.toHaveBeenCalled();
  });

  it("says when there was no ban to lift", async () => {
    expect(await liftPlayerBan(repository(), "u1", STAFF)).toEqual({ ok: true });
    const none = repository({ liftBan: vi.fn().mockResolvedValue("not_found") });
    expect(await liftPlayerBan(none, "u1", STAFF)).toEqual({ ok: false, error: "ban_not_found" });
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
