import { describe, expect, it } from "vitest";
import { isPathOpen, madridDate, recruitmentStatuses } from "./recruitment-path";

describe("isPathOpen", () => {
  it("respeta el interruptor del panel", () => {
    const now = new Date("2027-01-05T12:00:00Z");
    expect(isPathOpen({ isOpen: false, closesOn: null }, now)).toBe(false);
    expect(isPathOpen({ isOpen: true, closesOn: null }, now)).toBe(true);
  });

  it("sigue abierta todo el último día en hora de España", () => {
    const settings = { isOpen: true, closesOn: "2027-01-10" };
    // 23:30 del 10 en Madrid (UTC+1)
    expect(isPathOpen(settings, new Date("2027-01-10T22:30:00Z"))).toBe(true);
    // 00:30 del 11 en Madrid
    expect(isPathOpen(settings, new Date("2027-01-10T23:30:00Z"))).toBe(false);
  });
});

describe("madridDate", () => {
  it("usa el día de España, no el de UTC", () => {
    expect(madridDate(new Date("2027-07-01T22:30:00Z"))).toBe("2027-07-02");
  });
});

describe("recruitmentStatuses", () => {
  it("devuelve las cuatro vías en orden y cierra las que faltan", () => {
    const statuses = recruitmentStatuses(
      [{ path: "staff", isOpen: true, closesOn: null, summary: { es: "Coaches", en: null } }],
      new Date("2027-01-05T12:00:00Z"),
    );
    expect(statuses.map(({ path, open }) => [path, open])).toEqual([
      ["player", false],
      ["staff", true],
      ["creator", false],
      ["game", false],
    ]);
    expect(statuses[1]!.summary.es).toBe("Coaches");
  });
});
