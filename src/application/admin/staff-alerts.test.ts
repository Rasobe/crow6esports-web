import { describe, expect, it, vi } from "vitest";
import type { ScheduledJobLog } from "@/domain/admin/scheduled-job-log.repository";
import type { PendingReview } from "@/domain/players/rank-review";
import type { RankReviewRepository } from "@/domain/players/rank-review.repository";
import type { AdminCall, AdminCallRepository } from "@/domain/tournaments/admin-call";
import type { ChatModeration, ReportedMessage } from "@/domain/tournaments/chat-moderation";
import type { ReceivedGame } from "@/domain/tournaments/received-game";
import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { TryoutRequestRepository } from "@/domain/tryouts/tryout-request.repository";
import { countStaffAlerts, getStaffAlerts, type StaffAlertsDeps } from "./staff-alerts";

const NOW = new Date("2027-01-10T19:00:00.000Z");
const tournament = (id: string, extra: Partial<Tournament> = {}): Tournament =>
  ({ id, slug: id, status: "live", courtesyMinutes: 10, finishedAt: null, ...extra }) as Tournament;
const missingBoth = {
  id: "m1",
  status: "pending",
  teamAId: "a",
  teamBId: "b",
  startsAt: "2027-01-10T18:00:00.000Z",
  readyAAt: null,
  readyBAt: null,
} as TournamentMatch;
const call = {
  id: "c1",
  matchId: "m1",
  entryId: "a",
  reason: "other",
  message: "",
  createdAt: "",
  takenAt: null,
} as AdminCall;
const chatReport = { messageId: 1, matchId: "m1" } as ReportedMessage;

interface Setup {
  tournaments?: Tournament[];
  matches?: Record<string, TournamentMatch[]>;
  calls?: Record<string, AdminCall[]>;
  chat?: Record<string, ReportedMessage[]>;
  reviews?: PendingReview[];
  games?: Record<string, ReceivedGame[]>;
}

const deps = ({
  tournaments = [],
  matches = {},
  calls = {},
  chat = {},
  reviews = [],
  games = {},
}: Setup = {}): StaffAlertsDeps => ({
  tournaments: {
    list: async () => tournaments,
    listEntries: async () => [],
    listMatches: async (id: string) => matches[id] ?? [],
    listReports: async () => [],
  } as unknown as TournamentAdminRepository,
  calls: { listOpen: async (id: string) => calls[id] ?? [] } as unknown as AdminCallRepository,
  moderation: { listReports: async (id: string) => chat[id] ?? [] } as unknown as ChatModeration,
  games: { listGames: async (id) => games[id] ?? [] } satisfies Pick<
    ReceivedGameRepository,
    "listGames"
  >,
  reviews: { listPending: async () => reviews } as unknown as RankReviewRepository,
  tryouts: null,
  jobs: null,
});

describe("getStaffAlerts", () => {
  it("junta los avisos de los torneos en juego y omite los que no tienen nada", async () => {
    const alerts = await getStaffAlerts(
      deps({
        tournaments: [tournament("t1"), tournament("t2"), tournament("draft", { status: "draft" })],
        matches: { t1: [missingBoth], draft: [missingBoth] },
        calls: { t1: [call] },
      }),
      NOW,
    );
    expect(alerts.tournaments.map(({ tournament }) => tournament.id)).toEqual(["t1"]);
    expect(alerts.tournaments[0]?.needingAdmin).toHaveLength(1);
    expect(alerts.newTryouts).toBeNull();
    expect(alerts.jobs).toBeNull();
    expect(countStaffAlerts(alerts)).toBe(2);
  });

  it("de los acabados hace poco solo mira el chat", async () => {
    const recent = tournament("recent", {
      status: "finished",
      finishedAt: "2027-01-05T00:00:00.000Z",
    });
    const old = tournament("old", { status: "finished", finishedAt: "2026-12-01T00:00:00.000Z" });
    const alerts = await getStaffAlerts(
      deps({
        tournaments: [recent, old],
        matches: { recent: [missingBoth] },
        chat: { recent: [chatReport], old: [chatReport] },
      }),
      NOW,
    );
    expect(alerts.tournaments.map(({ tournament }) => tournament.id)).toEqual(["recent"]);
    expect(alerts.tournaments[0]?.needingAdmin).toEqual([]);
    expect(countStaffAlerts(alerts)).toBe(1);
  });

  it("avisa de las repeticiones por revisar, aunque el torneo acabara hace semanas", async () => {
    const old = tournament("old", { status: "finished", finishedAt: "2026-12-01T00:00:00.000Z" });
    const replay = { id: "g1", uploadedBy: "a" } as ReceivedGame;
    const fromBroadcast = { id: "g2", uploadedBy: null } as ReceivedGame;
    const alerts = await getStaffAlerts(
      deps({
        tournaments: [old, tournament("t1")],
        games: { old: [replay, fromBroadcast], t1: [fromBroadcast] },
      }),
      NOW,
    );
    expect(alerts.tournaments.map(({ tournament }) => tournament.id)).toEqual(["old"]);
    expect(alerts.tournaments[0]?.replays).toEqual([replay]);
    expect(countStaffAlerts(alerts)).toBe(1);
  });

  it("no avisa de las que llegan con un resultado que aún espera al rival", async () => {
    const replay = { id: "g1", uploadedBy: "a", onAirMatchId: missingBoth.id } as ReceivedGame;
    const alerts = await getStaffAlerts(
      deps({
        tournaments: [tournament("t1")],
        matches: { t1: [missingBoth] },
        games: { t1: [replay] },
      }),
      NOW,
    );
    expect(alerts.tournaments[0]?.replays ?? []).toEqual([]);
  });

  it("sin poder leer las repeticiones, los partidos siguen avisando", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = deps({ tournaments: [tournament("t1")], calls: { t1: [call] } });
    broken.games.listGames = async () => {
      throw new Error("db");
    };
    const alerts = await getStaffAlerts(broken, NOW);
    expect(alerts.failed).toEqual(["replays"]);
    expect(countStaffAlerts(alerts)).toBe(1);
    error.mockRestore();
  });

  it("al superadmin le cuenta los tryouts nuevos y las tareas que fallan", async () => {
    const tryouts = {
      list: vi.fn(async () => ({ items: [], total: 3 })),
    } as unknown as TryoutRequestRepository;
    const jobs = {
      list: async () => [
        {
          job: "pickem",
          lastRunAt: "2027-01-10T18:55:00.000Z",
          lastOkAt: null,
          failingSince: "2027-01-10T18:40:00.000Z",
          lastError: "boom",
        },
      ],
    } as unknown as ScheduledJobLog;
    const alerts = await getStaffAlerts({ ...deps(), tryouts, jobs }, NOW);
    expect(alerts.newTryouts).toBe(3);
    expect(tryouts.list).toHaveBeenCalledWith({ status: "new", page: 1, pageSize: 1 });
    expect(alerts.jobs?.find(({ job }) => job === "pickem")?.health).toBe("failing");
    expect(alerts.jobs?.find(({ job }) => job === "retention")?.health).toBe("never");
    expect(countStaffAlerts(alerts)).toBe(4);
  });

  it("si un apartado falla, el resto sale igual", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = deps({ reviews: [{ userId: "u" } as PendingReview] });
    broken.tournaments.list = async () => {
      throw new Error("db");
    };
    const alerts = await getStaffAlerts(broken, NOW);
    expect(alerts.failed).toEqual(["tournaments"]);
    expect(alerts.reviews).toHaveLength(1);
    error.mockRestore();
  });
});
