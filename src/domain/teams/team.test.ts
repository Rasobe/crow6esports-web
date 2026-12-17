import { describe, expect, it } from "vitest";
import {
  isInviteToken,
  isTeamError,
  isTeamFull,
  isTeamId,
  memberPermissions,
  splitRoster,
  TEAM_MAX_MEMBERS,
  teamMemberRanks,
  validateTeamDraft,
} from "./team";

describe("validateTeamDraft", () => {
  it("normaliza espacios y pone el tag en mayúsculas", () => {
    expect(validateTeamDraft({ name: "  Los   Cuervos ", tag: " c6x " })).toEqual({
      name: "Los Cuervos",
      tag: "C6X",
    });
  });

  it("rechaza nombres demasiado cortos o largos", () => {
    expect(validateTeamDraft({ name: "A", tag: "AB" })).toBe("invalid_name");
    expect(validateTeamDraft({ name: "x".repeat(33), tag: "AB" })).toBe("invalid_name");
  });

  it("acepta tags de 2 a 6 letras o números", () => {
    expect(validateTeamDraft({ name: "Crow", tag: "C" })).toBe("invalid_tag");
    expect(validateTeamDraft({ name: "Crow", tag: "TOOLONG" })).toBe("invalid_tag");
    expect(validateTeamDraft({ name: "Crow", tag: "C-6" })).toBe("invalid_tag");
    expect(validateTeamDraft({ name: "Crow", tag: "C6" })).toEqual({ name: "Crow", tag: "C6" });
  });
});

describe("identificadores", () => {
  it("reconoce ids de equipo y tokens de invitación", () => {
    expect(isTeamId("0b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f")).toBe(true);
    expect(isTeamId("nope")).toBe(false);
    expect(isInviteToken("aaaabbbbccccdddd")).toBe(true);
    expect(isInviteToken("AAAABBBBCCCCDDDD")).toBe(false);
  });

  it("reconoce solo los errores conocidos", () => {
    expect(isTeamError("team_full")).toBe(true);
    expect(isTeamError("boom")).toBe(false);
  });
});

it("un equipo está lleno al llegar al máximo", () => {
  expect(isTeamFull(TEAM_MAX_MEMBERS - 1)).toBe(false);
  expect(isTeamFull(TEAM_MAX_MEMBERS)).toBe(true);
});

describe("memberPermissions", () => {
  const member = (role: "owner" | "manager" | "member", plays = true) => ({
    publicId: role,
    displayName: role,
    avatarUrl: null,
    role,
    plays,
    joinedAt: "",
    ranks: [],
    rankStatus: null,
  });

  it("el dueño lo puede todo sobre los demás", () => {
    expect(memberPermissions("owner", member("manager"), false)).toEqual({
      setManager: true,
      setPlays: true,
      transfer: true,
      remove: true,
    });
  });

  it("el dueño solo cambia si juega o es staff sobre sí mismo", () => {
    expect(memberPermissions("owner", member("owner"), true)).toEqual({
      setManager: false,
      setPlays: true,
      transfer: false,
      remove: false,
    });
  });

  it("un manager gestiona a los miembros pero no toca al dueño ni a otros managers", () => {
    expect(memberPermissions("manager", member("member"), false)).toMatchObject({
      setPlays: true,
      remove: true,
      setManager: false,
      transfer: false,
    });
    expect(memberPermissions("manager", member("owner"), false)).toMatchObject({
      setPlays: false,
      remove: false,
    });
    expect(memberPermissions("manager", member("manager"), false).remove).toBe(false);
  });

  it("un miembro no puede hacer nada", () => {
    expect(Object.values(memberPermissions("member", member("member"), false))).not.toContain(true);
  });
});

it("splitRoster separa jugadores y staff", () => {
  const roster = splitRoster([
    {
      publicId: "a",
      displayName: "A",
      avatarUrl: null,
      role: "owner",
      plays: false,
      joinedAt: "",
      ranks: [],
      rankStatus: null,
    },
    {
      publicId: "b",
      displayName: "B",
      avatarUrl: null,
      role: "member",
      plays: true,
      joinedAt: "",
      ranks: [],
      rankStatus: null,
    },
  ]);
  expect(roster.players.map((item) => item.publicId)).toEqual(["b"]);
  expect(roster.staff.map((item) => item.publicId)).toEqual(["a"]);
});

describe("teamMemberRanks", () => {
  const rank = (playlist: "1v1" | "2v2" | "3v3", value: string) => ({
    playlist,
    rank: value,
    mmr: 1000,
    updatedAt: "",
  });

  it("enseña los tres modos en orden si el staff los ha verificado", () => {
    const ranks = [rank("3v3", "grand_champion_1"), rank("2v2", "champion_2")];
    expect(teamMemberRanks({ ranks, rankStatus: "verified" })).toEqual({
      kind: "verified",
      slots: [
        { playlist: "1v1", rank: null },
        { playlist: "2v2", rank: "champion_2" },
        { playlist: "3v3", rank: "grand_champion_1" },
      ],
    });
  });

  it("no enseña los rangos declarados mientras no estén verificados", () => {
    const ranks = [rank("2v2", "diamond_2")];
    for (const rankStatus of ["pending", "rejected", null] as const) {
      expect(teamMemberRanks({ ranks, rankStatus })).toEqual({ kind: "unverified" });
    }
  });

  it("sin rangos declarados no hay nada que enseñar", () => {
    expect(teamMemberRanks({ ranks: [], rankStatus: null })).toEqual({ kind: "none" });
    expect(teamMemberRanks({ ranks: [], rankStatus: "verified" })).toEqual({ kind: "none" });
  });
});
