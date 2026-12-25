import { describe, expect, it } from "vitest";
import { dueReminders } from "./tournament-reminder";

const startsAt = "2027-01-15T18:00:00Z";
const oneDay = { startsAt, format: "double_elim" as const, secondDayStartsAt: null };
const entry = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  status: "accepted" as const,
  checkedInAt: null,
  disqualifiedAt: null,
  ...extra,
});

describe("dueReminders", () => {
  it("avisa el día antes a las inscripciones aceptadas", () => {
    const reminders = dueReminders(
      { status: "registration", ...oneDay },
      [entry("a"), entry("b", { status: "pending" }), entry("c", { disqualifiedAt: "x" })],
      [],
      new Date("2027-01-14T19:00:00Z"),
    );
    expect(reminders).toEqual([{ kind: "day_before", entryIds: ["a"] }]);
  });

  it("no avisa antes de las 24 horas ni después de empezar", () => {
    const status = { status: "registration" as const, ...oneDay };
    expect(dueReminders(status, [entry("a")], [], new Date("2027-01-14T17:59:00Z"))).toEqual([]);
    expect(dueReminders(status, [entry("a")], [], new Date("2027-01-15T18:00:00Z"))).toEqual([]);
  });

  it("avisa del check-in a quien aún no lo ha hecho", () => {
    const reminders = dueReminders(
      { status: "check_in", ...oneDay },
      [entry("a"), entry("b", { checkedInAt: "2027-01-15T17:00:00Z" })],
      [],
      new Date("2027-01-10T10:00:00Z"),
    );
    expect(reminders).toEqual([{ kind: "check_in_open", entryIds: ["a"] }]);
  });

  it("con el check-in abierto el día antes, manda los dos", () => {
    const reminders = dueReminders(
      { status: "check_in", ...oneDay },
      [entry("a")],
      [],
      new Date("2027-01-15T17:00:00Z"),
    );
    expect(reminders.map(({ kind }) => kind)).toEqual(["day_before", "check_in_open"]);
  });

  it("no avisa de un torneo en juego o acabado", () => {
    const now = new Date("2027-01-15T17:00:00Z");
    expect(dueReminders({ status: "live", ...oneDay }, [entry("a")], [], now)).toEqual([]);
    expect(dueReminders({ status: "finished", ...oneDay }, [entry("a")], [], now)).toEqual([]);
  });
});
