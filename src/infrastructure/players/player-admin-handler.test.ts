import { MMR_CUTOFFS } from "@config/rl-ranks";
import { describe, expect, it, vi } from "vitest";
import type { PlayerAdminRepository } from "@/domain/players/player-admin.repository";
import { createPlayerAdminHandler } from "./player-admin-handler";

const ORIGIN = "https://crow6esports.com";
const USER = "8b0c4a3e-2f7d-4c1a-9a51-3c2e1f0d9b77";
const PUBLIC_ID = "ana1234567";
const ADMIN = { email: "ref@crow6.com", role: "admin" as const };

const post = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/admin/players`, {
    method: "POST",
    headers: { origin, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ userId: USER, publicId: PUBLIC_ID, ...fields }),
  });

function setup() {
  const repository: PlayerAdminRepository = {
    search: vi.fn(),
    get: vi.fn(),
    updateProfile: vi.fn().mockResolvedValue("saved"),
    updateRanks: vi.fn().mockResolvedValue("saved"),
    setReview: vi.fn().mockResolvedValue("saved"),
    addNote: vi.fn().mockResolvedValue(undefined),
    deleteNote: vi.fn().mockResolvedValue(true),
    setBan: vi.fn().mockResolvedValue("saved"),
    liftBan: vi.fn().mockResolvedValue("saved"),
  };
  const remover = { deleteAccount: vi.fn().mockResolvedValue(undefined) };
  const outbox = {
    deliver: vi.fn(),
    notifyUser: vi.fn().mockResolvedValue(undefined),
    withdraw: vi.fn(),
  };
  const handle = createPlayerAdminHandler({
    getRepository: () => repository,
    getOutbox: () => outbox,
    getRemover: () => remover,
    getCutoffs: async () => MMR_CUTOFFS,
    now: () => new Date("2026-12-17T12:00:00Z"),
  });
  return { repository, remover, handle };
}

const location = (response: Response) => response.headers.get("Location");

describe("player admin handler", () => {
  it("saves the ranks with the email of the session and goes back to the player", async () => {
    const { repository, handle } = setup();

    const response = await handle(
      post({
        intent: "ranks",
        rank_2v2: "champion_1",
        mmr_2v2: "1200",
        verify: "on",
        actor: "evil@x.com",
      }),
      ADMIN,
    );

    expect(location(response)).toBe(`/admin/players/${PUBLIC_ID}?done=ranks`);
    expect(repository.updateRanks).toHaveBeenCalledWith(
      USER,
      [{ playlist: "2v2", rank: "champion_1", mmr: 1200 }],
      true,
      "ref@crow6.com",
    );
  });

  it("reports why a change was not saved", async () => {
    const { handle } = setup();

    const response = await handle(
      post({ intent: "profile", displayName: "Ana", trackerUrl: "x" }),
      ADMIN,
    );

    expect(location(response)).toBe(`/admin/players/${PUBLIC_ID}?error=invalid_tracker`);
  });

  it("sets the review and says which status", async () => {
    const { handle } = setup();

    const response = await handle(post({ intent: "review", status: "verified" }), ADMIN);

    expect(location(response)).toBe(`/admin/players/${PUBLIC_ID}?done=review_verified`);
  });

  it("bans until the end of the chosen day, in Madrid", async () => {
    const { repository, handle } = setup();

    const response = await handle(
      post({ intent: "ban", reason: "No se presenta", lastDay: "2027-01-31" }),
      ADMIN,
    );

    expect(location(response)).toBe(`/admin/players/${PUBLIC_ID}?done=ban`);
    expect(repository.setBan).toHaveBeenCalledWith(
      USER,
      "No se presenta",
      "2027-01-31T22:59:00.000Z",
      ADMIN.email,
    );
    const invalid = await handle(post({ intent: "ban", reason: "Trampas", lastDay: "x" }), ADMIN);
    expect(location(invalid)).toBe(`/admin/players/${PUBLIC_ID}?error=invalid_ban_end`);
  });

  it("only deletes an account for the superadmin", async () => {
    const { remover, handle } = setup();

    const denied = await handle(post({ intent: "delete" }), ADMIN);
    expect(location(denied)).toBe(`/admin/players/${PUBLIC_ID}?error=forbidden`);
    expect(remover.deleteAccount).not.toHaveBeenCalled();

    const done = await handle(post({ intent: "delete" }), { ...ADMIN, role: "superadmin" });
    expect(location(done)).toBe("/admin/players?done=deleted");
    expect(remover.deleteAccount).toHaveBeenCalledWith(USER);
  });

  it("refuses other origins and requests without a staff session", async () => {
    const { repository, handle } = setup();

    expect((await handle(post({ intent: "ranks" }, "https://evil.example"), ADMIN)).status).toBe(
      403,
    );
    expect(
      (await handle(post({ intent: "ranks" }), { email: undefined, role: undefined })).status,
    ).toBe(403);
    expect(repository.updateRanks).not.toHaveBeenCalled();
  });

  it("goes back with a generic error when the database fails", async () => {
    const { repository, handle } = setup();
    vi.mocked(repository.updateProfile).mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await handle(post({ intent: "profile", displayName: "Ana" }), ADMIN);

    expect(location(response)).toBe(`/admin/players/${PUBLIC_ID}?error=failed`);
  });
});
