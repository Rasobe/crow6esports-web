import { describe, expect, it, vi } from "vitest";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import type { ReminderLog, ReminderMailer } from "@/domain/tournaments/tournament-reminder";
import type { Tournament } from "@/domain/tournaments/tournament";
import { scheduleSecondDay } from "@/domain/tournaments/second-day";
import { buildTournamentBracket } from "@/domain/tournaments/tournament-bracket";
import { sendTournamentReminders } from "./tournament-reminders";

const tournament = {
  id: "t",
  slug: "copa",
  name: "Copa",
  mode: "2v2",
  status: "check_in",
  startsAt: "2027-01-15T18:00:00.000Z",
} as Tournament;
const now = new Date("2027-01-12T10:00:00Z");

const entry = (id: string, extra: Partial<TournamentEntry> = {}) =>
  ({
    id,
    status: "accepted",
    checkedInAt: null,
    disqualifiedAt: null,
    ...extra,
  }) as TournamentEntry;

function setup({ claimed = true, fails = false } = {}) {
  const log: ReminderLog = {
    recipients: vi.fn().mockResolvedValue([
      { userId: "u1", email: "uno@example.com", locale: "es" },
      { userId: "u2", email: "dos@example.com", locale: "en" },
    ]),
    claim: vi.fn().mockResolvedValue(claimed),
    release: vi.fn().mockResolvedValue(undefined),
  };
  const mailer: ReminderMailer = {
    sendAll: fails
      ? vi.fn().mockRejectedValue(new Error("down"))
      : vi.fn().mockResolvedValue(undefined),
  };
  const repository = {
    listEntries: vi.fn().mockResolvedValue([entry("e1"), entry("e2")]),
    listMatches: vi.fn().mockResolvedValue([]),
  };
  return { log, mailer, repository };
}

describe("sendTournamentReminders", () => {
  it("manda el aviso del check-in a quien lo ha activado", async () => {
    const { log, mailer, repository } = setup();
    const outcome = await sendTournamentReminders({ repository, log, mailer }, tournament, now);
    expect(outcome).toEqual({ sent: 2, failed: 0 });
    expect(log.recipients).toHaveBeenCalledWith("t", ["e1", "e2"], "check_in_open");
    expect(mailer.sendAll).toHaveBeenCalledWith([
      { to: "uno@example.com", locale: "es", kind: "check_in_open", tournament },
      { to: "dos@example.com", locale: "en", kind: "check_in_open", tournament },
    ]);
  });

  it("no manda nada a quien ya lo tenía apuntado", async () => {
    const { log, mailer, repository } = setup({ claimed: false });
    const outcome = await sendTournamentReminders({ repository, log, mailer }, tournament, now);
    expect(outcome).toEqual({ sent: 0, failed: 0 });
    expect(mailer.sendAll).not.toHaveBeenCalled();
  });

  it("si el envío falla, lo desapunta para reintentarlo", async () => {
    const { log, mailer, repository } = setup({ fails: true });
    const outcome = await sendTournamentReminders({ repository, log, mailer }, tournament, now);
    expect(outcome).toEqual({ sent: 0, failed: 2 });
    expect(log.release).toHaveBeenCalledWith("t", "u1", "check_in_open");
    expect(log.release).toHaveBeenCalledWith("t", "u2", "check_in_open");
  });

  it("no lee nada de un torneo en juego", async () => {
    const { log, mailer, repository } = setup();
    const live = { ...tournament, status: "live" } as Tournament;
    expect(await sendTournamentReminders({ repository, log, mailer }, live, now)).toEqual({
      sent: 0,
      failed: 0,
    });
    expect(repository.listEntries).not.toHaveBeenCalled();
  });

  it("antes del segundo día manda a cada equipo vivo su serie", async () => {
    const { log, mailer, repository } = setup();
    const live = {
      ...tournament,
      status: "live",
      format: "double_elim",
      bestOf: { upper: 5, lower: 5, final: 7, swiss: 3 },
      secondDayStartsAt: "2027-01-16T16:00:00.000Z",
    } as Tournament;
    let id = 0;
    const teams = ["e1", "e2", "e3", "e4"].map((team, index) => ({ id: team, seed: index + 1 }));
    const matches = scheduleSecondDay(
      buildTournamentBracket(live, "double_elim", teams, () => `m${++id}`),
      live.secondDayStartsAt,
    ).map((match, index) => (index === 0 ? { ...match, teamAId: "e1", teamBId: "e2" } : match));
    repository.listEntries.mockResolvedValue([
      entry("e1", { name: "Crow 6" }),
      entry("e2", { name: "Nova" }),
      entry("e3"),
      entry("e4"),
    ]);
    repository.listMatches.mockResolvedValue(matches);

    const deps = { repository, log, mailer };
    await sendTournamentReminders(deps, live, new Date("2027-01-16T09:59:00Z"));
    expect(repository.listEntries).not.toHaveBeenCalled();

    const outcome = await sendTournamentReminders(deps, live, new Date("2027-01-16T10:00:00Z"));
    expect(outcome).toEqual({ sent: 2, failed: 0 });
    expect(log.recipients).toHaveBeenCalledExactlyOnceWith("t", ["e1", "e2"], "second_day");
    expect(mailer.sendAll).toHaveBeenCalledWith([
      expect.objectContaining({
        kind: "second_day",
        match: {
          number: expect.any(Number),
          startsAt: "2027-01-16T16:00:00.000Z",
          teams: ["Crow 6", "Nova"],
        },
      }),
      expect.objectContaining({ to: "dos@example.com" }),
    ]);
  });
});
