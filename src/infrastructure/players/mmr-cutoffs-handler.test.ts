import { MMR_CUTOFFS } from "@config/rl-ranks";
import { describe, expect, it, vi } from "vitest";
import type { MmrCutoffsRepository } from "@/domain/players/mmr-cutoffs.repository";
import { PLAYLISTS } from "@/domain/players/rl-profile";
import { createMmrCutoffsHandler } from "./mmr-cutoffs-handler";

const ORIGIN = "https://crow6esports.com";

const post = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/admin/ranks`, {
    method: "POST",
    headers: { origin, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });

const table = Object.fromEntries(
  PLAYLISTS.flatMap((playlist) =>
    MMR_CUTOFFS[playlist].map((value, index) => [`cut_${playlist}_${index}`, String(value)]),
  ),
);

function setup() {
  const repository: MmrCutoffsRepository = {
    get: vi.fn(),
    save: vi.fn().mockResolvedValue(undefined),
    reset: vi.fn().mockResolvedValue(undefined),
    listPeaks: vi.fn().mockResolvedValue([]),
    updatePeakRanks: vi.fn(),
  };
  const handle = createMmrCutoffsHandler({
    getRepository: () => repository,
    fallback: MMR_CUTOFFS,
  });
  return { repository, handle };
}

const location = (response: Response) => response.headers.get("Location");

describe("MMR cut-offs handler", () => {
  it("saves the table with the email of the session", async () => {
    const { repository, handle } = setup();
    const response = await handle(post({ ...table, updatedBy: "evil@x.com" }), "boss@crow6.com");
    expect(location(response)).toBe("/admin/ranks?done=saved&recalculated=0");
    expect(repository.save).toHaveBeenCalledWith(MMR_CUTOFFS, "boss@crow6.com");
  });

  it("goes back to the default table", async () => {
    const { repository, handle } = setup();
    const response = await handle(post({ intent: "reset" }), "boss@crow6.com");
    expect(location(response)).toBe("/admin/ranks?done=reset&recalculated=0");
    expect(repository.reset).toHaveBeenCalled();
  });

  it("sends back an invalid table, and refuses other origins or no session", async () => {
    const { handle } = setup();
    expect(location(await handle(post({ ...table, cut_2v2_3: "9999" }), "a@b.c"))).toBe(
      "/admin/ranks?error=invalid",
    );
    expect((await handle(post(table, "https://evil.example"), "a@b.c")).status).toBe(403);
    expect((await handle(post(table), undefined)).status).toBe(403);
  });
});
