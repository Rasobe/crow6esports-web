import { describe, expect, it, vi } from "vitest";
import type { AdminCall, AdminCallRepository } from "@/domain/tournaments/admin-call";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { MyEntry } from "@/domain/tournaments/tournament.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import { callAdmin, getMatchHelp } from "./admin-calls";

const tournament = { id: "t", status: "live" } as Tournament;
const match = { id: "m", teamAId: "a", teamBId: "b", status: "finished" } as TournamentMatch;
const mine = (id: string) => [{ id, canManage: false } as MyEntry];
const request = { reason: "other", message: "" } as const;
const setup = (open: Partial<AdminCall>[] = []) => {
  const add = vi.fn(async () => open.length === 0);
  return { add, calls: { listOpen: async () => open, add } as unknown as AdminCallRepository };
};

describe("callAdmin", () => {
  it("llama cualquiera del equipo, también con el partido cerrado", async () => {
    const { calls, add } = setup();
    const target = { tournament, match, entries: mine("a"), entryId: "a" };
    expect(await callAdmin(calls, target, request)).toEqual({ ok: true });
    expect(add).toHaveBeenCalledWith("t", { matchId: "m", entryId: "a", ...request });
  });

  it("no por un equipo ajeno, dos veces ni con el torneo terminado", async () => {
    const target = { tournament, match, entries: mine("a"), entryId: "a" };
    const { calls, add } = setup();
    expect(await callAdmin(calls, { ...target, entryId: "b" }, request)).toMatchObject({
      error: "not_in_match",
    });
    const ended = { ...tournament, status: "finished" as const };
    expect(await callAdmin(calls, { ...target, tournament: ended }, request)).toMatchObject({
      error: "match_closed",
    });
    expect(add).not.toHaveBeenCalled();
    expect(await callAdmin(setup([{}]).calls, target, request)).toMatchObject({
      error: "already_called",
    });
  });
});

describe("getMatchHelp", () => {
  it("solo enseña la llamada del propio equipo en ese partido", async () => {
    const { calls } = setup([
      { id: "1", matchId: "m", entryId: "b" },
      { id: "2", matchId: "otro", entryId: "a" },
    ]);
    const help = await getMatchHelp(calls, tournament, match, mine("a"));
    expect(help?.seats).toMatchObject([{ slot: "a", call: null }]);
    expect(await getMatchHelp(calls, tournament, match, mine("z"))).toBeNull();
  });
});
