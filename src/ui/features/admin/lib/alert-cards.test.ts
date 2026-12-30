import { describe, expect, it } from "vitest";
import type { TournamentAlerts } from "@/application/admin/staff-alerts";
import type { AdminCall } from "@/domain/tournaments/admin-call";
import type { ReportedMessage } from "@/domain/tournaments/chat-moderation";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import type { ReceivedGame } from "@/domain/tournaments/received-game";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { timeAgo, tournamentCards } from "./alert-cards";

const match = (id: string, position: number, teamAId: string | null, teamBId: string | null) =>
  ({
    id,
    side: "upper",
    round: 1,
    position,
    groupIndex: 0,
    teamAId,
    teamBId,
    startsAt: "2027-01-10T18:00:00.000Z",
  }) as TournamentMatch;
const matches = [match("m1", 0, "a", "b"), match("m2", 1, "c", "d"), match("m3", 2, "e", null)];
const entries = ["a", "b", "c", "d", "e"].map(
  (id) => ({ id, name: id.toUpperCase() }) as TournamentEntry,
);
const call = (matchId: string, extra: Partial<AdminCall> = {}) =>
  ({
    id: `c-${matchId}`,
    matchId,
    entryId: "c",
    reason: "rival_missing",
    message: "",
    createdAt: "2027-01-10T18:20:00.000Z",
    takenAt: null,
    ...extra,
  }) as AdminCall;
const group = (extra: Partial<TournamentAlerts>): TournamentAlerts => ({
  tournament: { slug: "copa" } as Tournament,
  entries,
  matches,
  needingAdmin: [],
  calls: [],
  chatReports: [],
  replays: [],
  ...extra,
});

describe("tournamentCards", () => {
  it("pone lo urgente primero y, dentro, en orden de partido", () => {
    const cards = tournamentCards(
      group({
        needingAdmin: [{ match: matches[1]!, reason: { kind: "missing", slot: "b" } }],
        calls: [call("m1", { takenAt: "2027-01-10T18:25:00.000Z" }), call("m1", { id: "x" })],
        chatReports: [
          { sentAt: "2027-01-10T18:10:00.000Z" } as ReportedMessage,
          { sentAt: "2027-01-10T18:30:00.000Z" } as ReportedMessage,
        ],
      }),
    );
    expect(cards.map(({ kind, matchNumber }) => [kind, matchNumber])).toEqual([
      ["call", 1],
      ["missing", 2],
      ["chat", null],
      ["call_taken", 1],
    ]);
    expect(cards[1]).toMatchObject({
      subject: "D",
      teams: ["C", "D"],
      href: "/admin/tournaments/copa#partido-m2",
    });
    expect(cards[2]).toMatchObject({
      count: 2,
      since: "2027-01-10T18:30:00.000Z",
      href: "/admin/tournaments/copa#moderacion",
    });
  });

  it("junta las repeticiones de cada partido y lleva a la primera en su página", () => {
    const replay = (id: string, onAirMatchId: string | null) =>
      ({ id, onAirMatchId, receivedAt: `2027-01-10T18:0${id}:00.000Z` }) as ReceivedGame;
    const cards = tournamentCards(
      group({
        replays: [replay("1", "m2"), replay("2", "m1"), replay("3", "m2"), replay("4", null)],
      }),
    );
    expect(cards.map(({ matchNumber, count }) => [matchNumber, count])).toEqual([
      [1, 1],
      [2, 2],
      [null, 1],
    ]);
    expect(cards[1]).toMatchObject({
      kind: "replays",
      teams: ["C", "D"],
      since: "2027-01-10T18:01:00.000Z",
      href: "/admin/tournaments/copa/replays?game=1",
    });
  });

  it("sin rival no hay cruce que mostrar, y la disputa no tiene hora", () => {
    const [card] = tournamentCards(
      group({ needingAdmin: [{ match: matches[2]!, reason: { kind: "disputed" } }] }),
    );
    expect(card).toMatchObject({ kind: "disputed", teams: null, since: null });
  });
});

describe("timeAgo", () => {
  const now = new Date("2027-01-10T19:00:00.000Z");
  it("usa la unidad que mejor se lee", () => {
    expect(timeAgo("2027-01-10T18:59:30.000Z", now)).toEqual({ unit: "now" });
    expect(timeAgo("2027-01-10T18:52:00.000Z", now)).toEqual({ unit: "minutes", count: 8 });
    expect(timeAgo("2027-01-10T16:10:00.000Z", now)).toEqual({ unit: "hours", count: 2 });
    expect(timeAgo("2027-01-07T18:00:00.000Z", now)).toEqual({ unit: "days", count: 3 });
  });
});
