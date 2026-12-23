import { describe, expect, it } from "vitest";
import {
  canChangeStatus,
  maxCapacity,
  needsTeam,
  nextEditionName,
  rankCapIssue,
  slugFromName,
  startersFor,
  defaultRegistrationClose,
} from "./tournament";

describe("defaultRegistrationClose", () => {
  const start = "2027-02-06T16:00:00.000Z";

  it("cierra 48 horas antes de empezar", () => {
    expect(defaultRegistrationClose(start, new Date("2027-01-20T10:00:00.000Z"))).toBe(
      "2027-02-04T16:00:00.000Z",
    );
  });

  it("con menos de 48 horas por delante, cierra al empezar", () => {
    expect(defaultRegistrationClose(start, new Date("2027-02-05T10:00:00.000Z"))).toBe(start);
  });
});

describe("modalidades", () => {
  it("pide los titulares de cada modalidad y equipo salvo en 1v1", () => {
    expect((["1v1", "2v2", "3v3"] as const).map(startersFor)).toEqual([1, 2, 3]);
    expect((["1v1", "2v2", "3v3"] as const).map(needsTeam)).toEqual([false, true, true]);
  });
});

describe("canChangeStatus", () => {
  it("permite avanzar y reabrir, pero no empezar a mano", () => {
    expect(canChangeStatus("draft", "registration")).toBe(true);
    expect(canChangeStatus("check_in", "registration")).toBe(true);
    expect(canChangeStatus("finished", "live")).toBe(true);
    expect(canChangeStatus("check_in", "live")).toBe(false);
    expect(canChangeStatus("live", "registration")).toBe(false);
  });
});

describe("maxCapacity", () => {
  it("depende del formato y de los grupos del suizo", () => {
    expect(maxCapacity("single_elim", 1)).toBe(64);
    expect(maxCapacity("double_elim", 1)).toBe(256);
    expect(maxCapacity("swiss", 2)).toBe(32);
  });
});

describe("slugFromName", () => {
  it("quita acentos y símbolos, y nunca queda vacío", () => {
    expect(slugFromName("  Copa de Ñandú: ¡2027! ")).toBe("copa-de-nandu-2027");
    expect(slugFromName("¡¡¡")).toBe("torneo");
    expect(slugFromName("a".repeat(59) + " bc")).toBe("a".repeat(59));
  });
});

describe("nextEditionName", () => {
  it("sube el último número del nombre", () => {
    expect(nextEditionName("Copa Crow #3")).toBe("Copa Crow #4");
    expect(nextEditionName("Copa 2027 Invierno")).toBe("Copa 2028 Invierno");
    expect(nextEditionName("Liga 9")).toBe("Liga 10");
  });

  it("sin número añade la segunda edición", () => {
    expect(nextEditionName("Copa Crow")).toBe("Copa Crow 2");
  });

  it("no pasa del largo máximo", () => {
    const long = "x".repeat(79);
    expect(nextEditionName(long)).toBe(long);
  });
});

describe("rango máximo", () => {
  const capped = { mode: "2v2" as const, maxRank: "champion_3" };
  const peak = (playlist: "1v1" | "2v2" | "3v3", rank: string) => ({ playlist, rank });

  it("no pide nada si el torneo no tiene límite", () => {
    expect(rankCapIssue({ mode: "2v2", maxRank: null }, [])).toBeNull();
  });

  it("deja entrar hasta el límite incluido, con el peak de la modalidad del torneo", () => {
    expect(rankCapIssue(capped, [peak("2v2", "champion_3")])).toBeNull();
    expect(
      rankCapIssue(capped, [peak("2v2", "diamond_1"), peak("3v3", "supersonic_legend")]),
    ).toBeNull();
  });

  it("rechaza a quien pasa del límite o no tiene peak en esa modalidad", () => {
    expect(rankCapIssue(capped, [peak("2v2", "grand_champion_1")])).toBe("over_rank_cap");
    expect(rankCapIssue(capped, [peak("3v3", "gold_1")])).toBe("rank_missing");
  });
});
