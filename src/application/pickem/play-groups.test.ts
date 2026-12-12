import { describe, expect, it, vi } from "vitest";
import { type PickemGroup, type PickemStage } from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PlayerRepository } from "@/domain/pickem/player.repository";
import { getPlayGroupStage, submitGroupPrediction } from "./play-groups";

const now = new Date("2027-01-10T12:00:00Z");
const teams = ["t1", "t2", "t3", "t4"];

const groupStage: PickemStage = {
  id: "s0",
  eventId: "e1",
  position: 0,
  kind: "groups",
  name: "Fase de grupos",
  startsAt: "2027-01-11T08:00:00Z",
  bracketFormat: null,
  zones: [
    { from: 1, to: 2, key: "direct" },
    { from: 3, to: 4, key: "eliminated" },
  ],
  seedMap: null,
  swiss: null,
};
const bracketStage: PickemStage = {
  ...groupStage,
  id: "s1",
  position: 1,
  kind: "bracket",
  name: "Playoffs",
  bracketFormat: "double_elim",
  zones: [],
};
const group: PickemGroup = {
  id: "g1",
  stageId: "s0",
  name: "Grupo A",
  position: 0,
  teamIds: teams,
  standings: null,
};

function stagesWith(overrides: Partial<PickemStageRepository> = {}): PickemStageRepository {
  return {
    listStages: vi.fn().mockResolvedValue([groupStage, bracketStage]),
    createStages: vi.fn(),
    updateGroupStage: vi.fn(),
    saveSeedMap: vi.fn(),
    updateSwissRules: vi.fn(),
    listGroups: vi.fn().mockResolvedValue([group]),
    getGroup: vi.fn().mockResolvedValue({ group, stage: groupStage }),
    replaceGroups: vi.fn(),
    setGroupStandings: vi.fn(),
    listAiGroupPicks: vi.fn().mockResolvedValue([]),
    replaceAiGroupPicks: vi.fn(),
    ...overrides,
  };
}

function playerWith(overrides: Partial<PlayerRepository> = {}): PlayerRepository {
  return {
    getProfile: vi.fn().mockResolvedValue({
      userId: "u1",
      displayName: "Rasobe",
      avatarUrl: null,
      acceptedTermsAt: "2027-01-01T00:00:00Z",
      publicId: "abc",
    }),
    acceptTerms: vi.fn(),
    listPicks: vi.fn().mockResolvedValue([]),
    savePick: vi.fn(),
    listGroupPicks: vi.fn().mockResolvedValue([]),
    saveGroupPick: vi.fn().mockResolvedValue("saved"),
    ...overrides,
  };
}

const pick = { groupId: "g1", order: ["t2", "t1", "t3", "t4"] };

describe("getPlayGroupStage", () => {
  it("is null for an event without a group stage", async () => {
    const stages = stagesWith({ listStages: vi.fn().mockResolvedValue([bracketStage]) });
    expect(await getPlayGroupStage(stages, null, "e1", now)).toBeNull();
  });

  it("is null while the group stage has no groups yet", async () => {
    const stages = stagesWith({ listGroups: vi.fn().mockResolvedValue([]) });
    expect(await getPlayGroupStage(stages, null, "e1", now)).toBeNull();
  });

  it("joins each group with the player's saved order", async () => {
    const player = playerWith({
      listGroupPicks: vi.fn().mockResolvedValue([{ ...pick, points: null }]),
    });
    const view = await getPlayGroupStage(stagesWith(), player, "e1", now);
    expect(view).toMatchObject({ name: "Fase de grupos", locked: false });
    expect(view?.groups[0]).toMatchObject({ id: "g1", pick: pick.order, points: null });
  });

  it("only shares the AI order once the group is closed", async () => {
    const aiPick = {
      groupId: "g1",
      order: ["t4", "t3", "t2", "t1"],
      reason: { es: "Motivo", en: "Reason" },
      points: null,
    };
    const stages = stagesWith({ listAiGroupPicks: vi.fn().mockResolvedValue([aiPick]) });
    expect((await getPlayGroupStage(stages, null, "e1", now))?.groups[0]?.ai).toBeNull();
    const later = new Date("2027-01-11T08:00:00Z");
    expect((await getPlayGroupStage(stages, null, "e1", later))?.groups[0]?.ai).toEqual({
      order: aiPick.order,
      reason: aiPick.reason,
      points: null,
    });
  });

  it("is locked once the stage starts", async () => {
    const later = new Date("2027-01-11T08:00:00Z");
    expect((await getPlayGroupStage(stagesWith(), null, "e1", later))?.locked).toBe(true);
  });
});

describe("submitGroupPrediction", () => {
  it("saves a valid order before the stage starts", async () => {
    const player = playerWith();
    expect(await submitGroupPrediction(stagesWith(), player, pick, now)).toEqual({ ok: true });
    expect(player.saveGroupPick).toHaveBeenCalledWith(pick);
  });

  it("rejects an order that does not have exactly the group teams", async () => {
    const player = playerWith();
    const result = await submitGroupPrediction(
      stagesWith(),
      player,
      { groupId: "g1", order: ["t1", "t1", "t3", "t4"] },
      now,
    );
    expect(result).toEqual({ ok: false, error: "invalid_order" });
    expect(player.saveGroupPick).not.toHaveBeenCalled();
  });

  it("is locked after the stage starts or once the group has standings", async () => {
    const later = new Date("2027-01-11T09:00:00Z");
    expect(await submitGroupPrediction(stagesWith(), playerWith(), pick, later)).toEqual({
      ok: false,
      error: "locked",
    });
    const closed = stagesWith({
      getGroup: vi
        .fn()
        .mockResolvedValue({ group: { ...group, standings: teams }, stage: groupStage }),
    });
    expect(await submitGroupPrediction(closed, playerWith(), pick, now)).toEqual({
      ok: false,
      error: "locked",
    });
  });

  it("reports the database lock when RLS rejects the save", async () => {
    const player = playerWith({ saveGroupPick: vi.fn().mockResolvedValue("locked") });
    expect(await submitGroupPrediction(stagesWith(), player, pick, now)).toEqual({
      ok: false,
      error: "locked",
    });
  });

  it("needs an existing group and an accepted profile", async () => {
    const missing = stagesWith({ getGroup: vi.fn().mockResolvedValue(null) });
    expect(await submitGroupPrediction(missing, playerWith(), pick, now)).toEqual({
      ok: false,
      error: "not_found",
    });
    const guest = playerWith({ getProfile: vi.fn().mockResolvedValue(null) });
    expect(await submitGroupPrediction(stagesWith(), guest, pick, now)).toEqual({
      ok: false,
      error: "no_profile",
    });
  });
});
