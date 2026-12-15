import { describe, expect, it, vi } from "vitest";
import type { MatchReplayRepository } from "@/domain/tournaments/match-replay";
import type { MyEntry } from "@/domain/tournaments/tournament.repository";
import { setMatchReplay } from "./match-replays";

const MINE = "11111111-1111-4111-8111-111111111111";
const RIVAL = "22222222-2222-4222-8222-222222222222";
const match = {
  id: "m1",
  teamAId: RIVAL,
  teamBId: MINE,
  status: "finished" as const,
  isForfeit: false,
};
const entries = [{ id: MINE, canManage: false }] as unknown as MyEntry[];
const repository = () =>
  ({
    listReplays: vi.fn(),
    saveReplay: vi.fn().mockResolvedValue(undefined),
    deleteReplay: vi.fn().mockResolvedValue(undefined),
  }) satisfies MatchReplayRepository;

describe("setMatchReplay", () => {
  it("guarda el enlace limpio en el lado del equipo de quien lo pone", async () => {
    const repo = repository();
    const result = await setMatchReplay(
      repo,
      match,
      entries,
      MINE,
      "https://ballchasing.com/group/abcd/",
    );
    expect(result).toEqual({ ok: true, removed: false });
    expect(repo.saveReplay).toHaveBeenCalledWith("m1", "b", "https://ballchasing.com/group/abcd");
  });

  it("con el campo vacío lo quita", async () => {
    const repo = repository();
    expect(await setMatchReplay(repo, match, entries, MINE, " ")).toEqual({
      ok: true,
      removed: true,
    });
    expect(repo.deleteReplay).toHaveBeenCalledWith("m1", "b");
  });

  it("no deja hacerlo por otro equipo, antes de jugar ni con otra web", async () => {
    const repo = repository();
    const url = "https://ballchasing.com/replay/abcd";
    expect(await setMatchReplay(repo, match, entries, RIVAL, url)).toEqual({
      ok: false,
      error: "not_in_match",
    });
    expect(await setMatchReplay(repo, { ...match, status: "live" }, entries, MINE, url)).toEqual({
      ok: false,
      error: "replay_closed",
    });
    expect(
      await setMatchReplay(repo, match, entries, MINE, "https://evil.example/replay/abcd"),
    ).toEqual({ ok: false, error: "invalid_replay" });
    expect(repo.saveReplay).not.toHaveBeenCalled();
  });
});
