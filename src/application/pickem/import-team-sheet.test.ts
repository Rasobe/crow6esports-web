import { describe, expect, it, vi } from "vitest";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type { RawTeamRow } from "@/domain/pickem/team-import";
import { importTeamSheet, previewTeamImport } from "./import-team-sheet";

const event: PickemEvent = {
  id: "e1",
  slug: "brsl",
  name: "BRSL",
  startsOn: "2027-01-11",
  endsOn: "2027-01-12",
  format: "single_elim",
  status: "draft",
  season: 2027,
};

const row = (line: number, club: string, mmr: string, logoUrl = ""): RawTeamRow => ({
  line,
  club,
  tag: "",
  region: "EU",
  logoUrl,
  players: [
    { name: "a", mmr },
    { name: "b", mmr },
    { name: "c", mmr },
    { name: "", mmr: "" },
  ],
});

function setup({ series = 0, groups = 0 } = {}) {
  const repository = {
    listSeries: vi.fn().mockResolvedValue(Array.from({ length: series }, () => ({}))),
    listTeamLogos: vi
      .fn()
      .mockResolvedValue([{ name: "Low", logoUrl: "/old.png", eventStartsOn: "2026-01-01" }]),
    replaceTeams: vi.fn().mockResolvedValue(undefined),
  } as unknown as PickemRepository;
  const stages = {
    listGroups: vi
      .fn()
      .mockResolvedValue(Array.from({ length: groups }, (_, index) => ({ stageId: "g", index }))),
    replaceGroups: vi.fn().mockResolvedValue(undefined),
  } as unknown as PickemStageRepository;
  return { repository, stages };
}

describe("previewTeamImport", () => {
  it("numbers the seeds from the highest average", () => {
    const preview = previewTeamImport([row(2, "Low", "1400"), row(3, "High", "1700")]);
    expect(preview.ok && preview.teams.map((t) => [t.seed, t.name, t.averageMmr])).toEqual([
      [1, "High", 1700],
      [2, "Low", 1400],
    ]);
  });
});

describe("importTeamSheet", () => {
  it("replaces the teams, reusing a known logo when the sheet has none", async () => {
    const { repository, stages } = setup();
    const rows = [row(2, "Low", "1400"), row(3, "High", "1700", "https://x.test/h.png")];
    expect(await importTeamSheet(repository, stages, event, rows)).toEqual({ ok: true, count: 2 });
    expect(repository.replaceTeams).toHaveBeenCalledWith("e1", [
      expect.objectContaining({ name: "High", seed: 1, logoUrl: "https://x.test/h.png" }),
      expect.objectContaining({ name: "Low", seed: 2, logoUrl: "/old.png", tag: null }),
    ]);
  });

  it("empties the groups already drawn so they are drawn again", async () => {
    const { repository, stages } = setup({ groups: 2 });
    expect(await importTeamSheet(repository, stages, event, [row(2, "A", "1500")])).toEqual({
      ok: true,
      count: 1,
    });
    expect(stages.replaceGroups).toHaveBeenCalledTimes(1);
    expect(stages.replaceGroups).toHaveBeenCalledWith("g", []);
  });

  it("only works in draft and before the bracket", async () => {
    const rows = [row(2, "A", "1500")];
    const draft = setup();
    expect(
      await importTeamSheet(draft.repository, draft.stages, { ...event, status: "open" }, rows),
    ).toEqual({ ok: false, error: "teams_not_draft" });
    const bracket = setup({ series: 1 });
    expect(await importTeamSheet(bracket.repository, bracket.stages, event, rows)).toEqual({
      ok: false,
      error: "bracket_exists",
    });
    expect(bracket.repository.replaceTeams).not.toHaveBeenCalled();
  });

  it("saves nothing when a row is wrong", async () => {
    const { repository, stages } = setup();
    const result = await importTeamSheet(repository, stages, event, [row(2, "", "1500")]);
    expect(result).toEqual({ ok: false, error: "invalid_sheet" });
    expect(repository.replaceTeams).not.toHaveBeenCalled();
  });
});
