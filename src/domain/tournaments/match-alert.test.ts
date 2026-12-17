import { describe, expect, it } from "vitest";
import { matchesNeedingAdmin } from "./match-alert";
import type { MatchReport } from "./match-report";
import type { TournamentMatch } from "./tournament-bracket";

const match = (id: string, extra: Partial<TournamentMatch> = {}): TournamentMatch =>
  ({
    id,
    status: "pending",
    teamAId: "a",
    teamBId: "b",
    startsAt: "2027-01-10T18:00:00.000Z",
    readyAAt: null,
    readyBAt: null,
    ...extra,
  }) as TournamentMatch;
const READY = "2027-01-10T17:55:00.000Z";
const at = (time: string) => new Date(`2027-01-10T${time}:00.000Z`);
const report = (matchId: string, slot: "a" | "b", a: number, b: number): MatchReport => ({
  matchId,
  slot,
  games: [
    { a, b },
    { a, b },
  ],
  evidenceFile: null,
  reportedAt: "2027-01-10T18:30:00.000Z",
});

describe("matchesNeedingAdmin", () => {
  it("avisa de quién falta solo al acabar la cortesía", () => {
    const matches = [
      match("m1"),
      match("m2", { readyAAt: READY }),
      match("m3", { readyBAt: READY }),
    ];
    expect(matchesNeedingAdmin(matches, [], 10, at("18:09"))).toEqual([]);
    expect(
      matchesNeedingAdmin(matches, [], 10, at("18:10")).map(({ match, reason }) => [
        match.id,
        reason,
      ]),
    ).toEqual([
      ["m1", { kind: "both_missing" }],
      ["m2", { kind: "missing", slot: "b" }],
      ["m3", { kind: "missing", slot: "a" }],
    ]);
  });

  it("avisa de los resultados en disputa", () => {
    const reports = [report("m1", "a", 1, 0), report("m1", "b", 0, 1)];
    const alerts = matchesNeedingAdmin(
      [match("m1", { readyAAt: READY, readyBAt: READY })],
      reports,
      10,
      at("19:00"),
    );
    expect(alerts.map(({ reason }) => reason)).toEqual([{ kind: "disputed" }]);
  });

  it("ignora los partidos acabados y los que ya tienen resultado", () => {
    const finished = match("m1", { status: "finished" });
    const reported = match("m2");
    expect(
      matchesNeedingAdmin([finished, reported], [report("m2", "a", 1, 0)], 10, at("18:35")),
    ).toEqual([]);
  });
});
