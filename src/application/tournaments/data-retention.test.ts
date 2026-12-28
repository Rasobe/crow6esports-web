import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ExpiredTournament, TournamentRetention } from "@/domain/tournaments/data-retention";
import type { EvidenceFiles } from "@/domain/tournaments/match-evidence";
import { PURGE_BATCH, purgeExpiredTournamentData } from "./data-retention";

const NOW = new Date("2027-03-01T12:00:00.000Z");
const expired: ExpiredTournament[] = [
  { id: "t1", slug: "copa", matchIds: ["m1", "m2"] },
  { id: "t2", slug: "liga", matchIds: [] },
];

let retention: TournamentRetention & {
  listExpired: ReturnType<typeof vi.fn>;
  purge: ReturnType<typeof vi.fn>;
};
let files: EvidenceFiles & { removeForMatch: ReturnType<typeof vi.fn> };
const run = () => purgeExpiredTournamentData({ retention, files }, NOW);

beforeEach(() => {
  retention = {
    listExpired: vi.fn(async () => expired),
    purge: vi.fn(async () => {}),
  };
  files = {
    save: async () => {},
    read: async () => null,
    remove: async () => {},
    removeForMatch: vi.fn(async (matchId: string) => (matchId === "m1" ? 2 : 1)),
  };
});

describe("purgeExpiredTournamentData", () => {
  it("asks for tournaments finished more than 60 days ago, a few at a time", async () => {
    await run();
    expect(retention.listExpired).toHaveBeenCalledWith(
      new Date("2026-12-31T12:00:00.000Z"),
      PURGE_BATCH,
    );
  });

  it("removes every match's evidence and then the private data", async () => {
    expect(await run()).toEqual({ purged: 2, files: 3, failed: 0 });
    expect(files.removeForMatch.mock.calls).toEqual([["m1"], ["m2"]]);
    expect(retention.purge.mock.calls).toEqual([["t1"], ["t2"]]);
  });

  it("leaves a tournament pending when its files cannot be removed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    files.removeForMatch.mockRejectedValueOnce(new Error("storage down"));
    expect(await run()).toEqual({ purged: 1, files: 0, failed: 1 });
    expect(retention.purge.mock.calls).toEqual([["t2"]]);
  });

  it("does nothing when no tournament has expired", async () => {
    retention.listExpired.mockResolvedValueOnce([]);
    expect(await run()).toEqual({ purged: 0, files: 0, failed: 0 });
    expect(retention.purge).not.toHaveBeenCalled();
  });
});
