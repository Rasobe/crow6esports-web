import { describe, expect, it } from "vitest";
import {
  canRegisterTeam,
  canWithdraw,
  initialEntryStatus,
  takenPlayers,
  validateRoster,
} from "./registration";

const members = [
  ...["ana", "leo", "max", "noa", "eva", "iris"].map((publicId) => ({ publicId, plays: true })),
  { publicId: "coach", plays: false },
];

describe("validateRoster", () => {
  it("acepta los titulares de la modalidad con hasta 2 suplentes", () => {
    const starters = ["ana", "leo", "max"];
    expect(validateRoster("3v3", { starters, substitutes: [] }, members)).toBeNull();
    expect(validateRoster("3v3", { starters, substitutes: ["noa", "eva"] }, members)).toBeNull();
    expect(
      validateRoster("2v2", { starters: ["ana", "leo"], substitutes: [] }, members),
    ).toBeNull();
  });

  it("rechaza un número de titulares que no es el de la modalidad", () => {
    const roster = { starters: ["ana", "leo"], substitutes: [] };
    expect(validateRoster("3v3", roster, members)).toBe("wrong_starters");
    expect(validateRoster("1v1", roster, members)).toBe("wrong_starters");
  });

  it("rechaza más de 2 suplentes", () => {
    const roster = { starters: ["ana", "leo"], substitutes: ["max", "noa", "eva"] };
    expect(validateRoster("2v2", roster, members)).toBe("too_many_substitutes");
  });

  it("rechaza a quien aparece dos veces", () => {
    const roster = { starters: ["ana", "leo"], substitutes: ["ana"] };
    expect(validateRoster("2v2", roster, members)).toBe("duplicated_player");
  });

  it("rechaza a quien no es del equipo y al staff, también como suplente", () => {
    const starters = ["ana", "leo"];
    expect(validateRoster("2v2", { starters, substitutes: ["otro"] }, members)).toBe(
      "not_a_member",
    );
    expect(validateRoster("2v2", { starters, substitutes: ["coach"] }, members)).toBe("is_staff");
  });
});

describe("takenPlayers", () => {
  it("devuelve titulares y suplentes que ya juegan con otro equipo", () => {
    const roster = { starters: ["ana", "leo"], substitutes: ["max"] };
    expect(takenPlayers(roster, new Set(["leo", "max", "otro"]))).toEqual(["leo", "max"]);
    expect(takenPlayers(roster, new Set())).toEqual([]);
  });
});

describe("initialEntryStatus", () => {
  it("acepta o deja pendiente según la aprobación mientras haya plaza", () => {
    expect(initialEntryStatus({ capacity: 8, approval: "auto" }, 7)).toBe("accepted");
    expect(initialEntryStatus({ capacity: 8, approval: "manual" }, 7)).toBe("pending");
  });

  it("manda a la lista de espera si está lleno, con cualquier aprobación", () => {
    expect(initialEntryStatus({ capacity: 8, approval: "auto" }, 8)).toBe("waitlisted");
    expect(initialEntryStatus({ capacity: 8, approval: "manual" }, 8)).toBe("waitlisted");
  });
});

describe("canRegisterTeam", () => {
  it("deja al dueño y a los managers, no a los miembros", () => {
    const open = { mode: "3v3", status: "registration" } as const;
    expect(canRegisterTeam(open, "owner")).toBe(true);
    expect(canRegisterTeam(open, "manager")).toBe(true);
    expect(canRegisterTeam(open, "member")).toBe(false);
    expect(canRegisterTeam(open, null)).toBe(false);
  });

  it("solo con la inscripción abierta y en modalidades de equipo", () => {
    expect(canRegisterTeam({ mode: "3v3", status: "check_in" }, "owner")).toBe(false);
    expect(canRegisterTeam({ mode: "1v1", status: "registration" }, "owner")).toBe(false);
  });
});

describe("canWithdraw", () => {
  it("permite retirarse hasta que empieza el torneo", () => {
    expect(canWithdraw({ status: "registration" }, "pending")).toBe(true);
    expect(canWithdraw({ status: "check_in" }, "accepted")).toBe(true);
    expect(canWithdraw({ status: "live" }, "accepted")).toBe(false);
  });

  it("no permite borrar una inscripción rechazada", () => {
    expect(canWithdraw({ status: "registration" }, "rejected")).toBe(false);
  });
});
