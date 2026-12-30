import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import type { MatchReport } from "@/domain/tournaments/match-report";
import { dueNotices } from "@/domain/tournaments/player-notice";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  buildTournamentBracket,
  type TournamentMatch,
} from "@/domain/tournaments/tournament-bracket";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { NotificationOutbox } from "@/domain/players/notification";
import { sendPlayerNotices } from "./player-notices";
import type { NotificationLinks } from "./tournament-notifications";

const START = "2027-01-10T18:00:00.000Z";
const minute = (value: number) => new Date(Date.parse(START) + value * 60_000);
const base = {
  id: "t",
  slug: "copa",
  status: "live",
  startsAt: START,
  courtesyMinutes: 10,
  bestOf: { upper: 3, lower: 3, final: 3, swiss: 3 },
} as Tournament;

const entry = (id: string, extra: Partial<TournamentEntry> = {}): TournamentEntry =>
  ({
    id,
    name: id,
    status: "accepted",
    checkedInAt: START,
    disqualifiedAt: null,
    ...extra,
  }) as TournamentEntry;

const bracket = (): TournamentMatch[] => {
  let id = 0;
  return buildTournamentBracket(
    base,
    "single_elim",
    ["e1", "e2", "e3", "e4"].map((entryId, index) => ({ id: entryId, seed: index + 1 })),
    () => `m${++id}`,
  );
};

const report = (matchId: string, slot: "a" | "b", at: number): MatchReport => ({
  matchId,
  slot,
  games: [
    { a: 1, b: 0 },
    { a: 1, b: 0 },
  ],
  evidenceFile: null,
  reportedAt: minute(at).toISOString(),
});

describe("dueNotices", () => {
  const entries = ["e1", "e2", "e3", "e4"].map((id) => entry(id));

  it("avisa a los dos equipos de cada partido que ya tiene rival", () => {
    const notices = dueNotices(
      { tournament: base, entries, matches: bracket(), reports: [] },
      minute(0),
    );
    const ready = notices.filter((notice) => notice.kind === "match_ready");
    expect(ready.map((notice) => notice.entryIds.toSorted())).toEqual([
      ["e1", "e4"],
      ["e2", "e3"],
    ]);
  });

  it("vuelve a avisar si un admin cambia los equipos del cruce", () => {
    const matches = bracket();
    const [first] = dueNotices({ tournament: base, entries, matches, reports: [] }, minute(0));
    if (first?.kind !== "match_ready") throw new Error("se esperaba un partido");
    const swapped = matches.map((match) =>
      match.id === first.match.id ? { ...match, teamBId: "e9" } : match,
    );
    const [second] = dueNotices(
      { tournament: base, entries, matches: swapped, reports: [] },
      minute(0),
    );
    expect(second!.key).not.toBe(first!.key);
  });

  it("avisa al rival cuando el otro pone el resultado y aún puede contestar", () => {
    const matches = bracket();
    const match = matches.find((item) => item.teamAId === "e1")!;
    const reports = [report(match.id, "a", 20)];
    const notices = dueNotices({ tournament: base, entries, matches, reports }, minute(21));
    const reported = notices.filter((notice) => notice.kind === "result_reported");
    expect(reported).toEqual([
      expect.objectContaining({
        entryIds: ["e4"],
        reporterId: "e1",
        until: minute(25),
        isLastCall: false,
      }),
    ]);
    // Pasado el plazo el resultado ya vale: no hay nada que contestar
    const late = dueNotices({ tournament: base, entries, matches, reports }, minute(25));
    expect(late.some((notice) => notice.kind === "result_reported")).toBe(false);
  });

  it("a falta de 2 minutos avisa otra vez, y corregir el resultado empieza de nuevo", () => {
    const matches = bracket();
    const match = matches.find((item) => item.teamAId === "e1")!;
    const reported = (at: number, now: number) =>
      dueNotices(
        { tournament: base, entries, matches, reports: [report(match.id, "a", at)] },
        minute(now),
      ).filter((notice) => notice.kind === "result_reported");
    expect(reported(20, 22)).toHaveLength(1);
    const [first, last] = reported(20, 23);
    expect(last).toMatchObject({ entryIds: ["e4"], isLastCall: true });
    expect(last!.key).not.toBe(first!.key);
    // Con otra hora límite, la base de datos no lo da por avisado
    const [corrected, ...rest] = reported(23, 24);
    expect(rest).toEqual([]);
    expect(corrected!.key).not.toBe(first!.key);
  });

  it("no avisa a quien está descalificado ni de partidos con él", () => {
    const withOut = entries.map((item) =>
      item.id === "e4" ? { ...item, disqualifiedAt: START } : item,
    );
    const notices = dueNotices(
      { tournament: base, entries: withOut, matches: bracket(), reports: [] },
      minute(0),
    );
    expect(notices.flatMap((notice) => notice.entryIds)).not.toContain("e4");
    expect(notices.flatMap((notice) => notice.entryIds)).not.toContain("e1");
  });

  it("en el check-in avisa solo a los aceptados que aún no lo han hecho", () => {
    const tournament = { ...base, status: "check_in" } as Tournament;
    const list = [
      entry("e1", { checkedInAt: null }),
      entry("e2"),
      entry("e3", { checkedInAt: null, status: "waitlisted" }),
    ];
    const notices = dueNotices({ tournament, entries: list, matches: [], reports: [] }, minute(0));
    expect(notices).toEqual([{ kind: "check_in_open", key: "check_in", entryIds: ["e1"] }]);
  });

  it("no avisa de nada en un torneo cerrado", () => {
    const tournament = { ...base, status: "finished" } as Tournament;
    expect(dueNotices({ tournament, entries, matches: bracket(), reports: [] }, minute(0))).toEqual(
      [],
    );
  });
});

describe("sendPlayerNotices", () => {
  let repository: TournamentAdminRepository;
  const deliver = vi.fn<NotificationOutbox["deliver"]>(async () => {});
  const links: NotificationLinks = {
    tournament: (slug) => `/tournaments/${slug}`,
    match: (slug, number) => `/tournaments/${slug}/m/${number}`,
    account: "/account",
  };

  beforeEach(() => {
    deliver.mockReset();
    deliver.mockImplementation(async () => {});
    const matches = bracket();
    repository = {
      listEntries: async () => ["e1", "e2", "e3", "e4"].map((id) => entry(id)),
      listMatches: async () => matches,
      listReports: async () => [],
    } as Partial<TournamentAdminRepository> as TournamentAdminRepository;
  });

  const send = (tournament: Tournament = base) =>
    sendPlayerNotices(
      { repository, outbox: { deliver, notifyUser: vi.fn(), withdraw: vi.fn() }, links },
      tournament,
      minute(0),
    );

  it("deja los avisos en la campana de cada equipo del partido", async () => {
    expect(await send()).toBe(2);
    const [[tournamentId, notifications]] = deliver.mock.calls;
    expect(tournamentId).toBe(base.id);
    expect(notifications.map(({ entryIds }) => entryIds)).toEqual([
      ["e1", "e4"],
      ["e2", "e3"],
    ]);
    // La clave lleva el torneo: la del aviso solo es única dentro de él
    expect(notifications[0]?.key.startsWith(`${base.id}:ready:`)).toBe(true);
    expect(notifications[0]).toMatchObject({
      kind: "match_ready",
      data: { tournament: base.name, match: 1 },
      linkPath: "/tournaments/copa/m/1",
    });
  });

  it("en un torneo privado también lleva directo al partido", async () => {
    await send({ ...base, slug: "copa-x7k2", isPrivate: true });
    const [[, notifications]] = deliver.mock.calls;
    expect(notifications[0]?.linkPath).toBe("/tournaments/copa-x7k2/m/1");
  });

  it("no avisa de nada en un torneo cerrado", async () => {
    expect(
      await sendPlayerNotices(
        { repository, outbox: { deliver, notifyUser: vi.fn(), withdraw: vi.fn() }, links },
        { ...base, status: "finished" },
        minute(0),
      ),
    ).toBe(0);
    expect(deliver).not.toHaveBeenCalled();
  });
});
