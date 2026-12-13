import { describe, expect, it } from "vitest";
import {
  isInviteToken,
  isTeamError,
  isTeamFull,
  isTeamId,
  TEAM_MAX_MEMBERS,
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
