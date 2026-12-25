import { describe, expect, it } from "vitest";
import { scheduleSecondDay, secondDayReminders } from "./second-day";
import { applyTournamentResult, buildTournamentBracket } from "./tournament-bracket";
import type { TournamentMatch } from "./tournament-bracket";
import type { Tournament } from "./tournament";

const SECOND_DAY = "2027-04-18T15:00:00.000Z";
const tournament = {
  id: "t",
  status: "live",
  format: "double_elim",
  startsAt: "2027-04-17T14:00:00.000Z",
  secondDayStartsAt: SECOND_DAY,
  bestOf: { upper: 5, lower: 5, final: 7, swiss: 3 },
  grandFinalReset: false,
} as Tournament;
const entries = Array.from({ length: 16 }, (_, index) => ({
  id: `e${index + 1}`,
  disqualifiedAt: null as string | null,
}));
const at = (time: string) => new Date(`2027-04-18T${time}:00Z`);

/** El sábado entero jugado: gana siempre el equipo A. */
function playFirstDay(): TournamentMatch[] {
  let id = 0;
  const bracket = buildTournamentBracket(
    tournament,
    "double_elim",
    entries.map((entry, index) => ({ id: entry.id, seed: index + 1 })),
    () => `m${++id}`,
  );
  const later = new Map(scheduleSecondDay(bracket, SECOND_DAY).map((match) => [match.id, match]));
  let matches = bracket.map((match) => later.get(match.id) ?? match);
  for (;;) {
    const next = matches.find(
      (match) =>
        !later.has(match.id) && match.status !== "finished" && match.teamAId && match.teamBId,
    );
    if (!next) return matches;
    matches = play(matches, next.id);
  }
}

function play(matches: TournamentMatch[], id: string): TournamentMatch[] {
  const result = applyTournamentResult(matches, id, { scoreA: 3, scoreB: 0 });
  if (!result.ok) throw new Error(result.error);
  const changed = new Map(result.changed.map((match) => [match.id, match]));
  return matches.map((match) => changed.get(match.id) ?? match);
}

describe("secondDayReminders", () => {
  const matches = playFirstDay();
  const remind = (now: Date, list = matches, teams = entries, cup = tournament) =>
    secondDayReminders(cup, teams, list, now);

  it("avisa solo a los cuatro equipos vivos, cada uno con su serie y su hora", () => {
    const reminders = remind(at("09:00"));
    expect(reminders.map(({ match }) => match.startsAt)).toEqual([
      "2027-04-18T15:00:00.000Z",
      "2027-04-18T16:00:00.000Z",
    ]);
    const alive = reminders.flatMap(({ entryIds }) => entryIds);
    expect(new Set(alive).size).toBe(4);
    const losses = (id: string) =>
      matches.filter(
        (match) =>
          match.winnerId && match.winnerId !== id && [match.teamAId, match.teamBId].includes(id),
      ).length;
    expect(
      entries
        .filter(({ id }) => losses(id) < 2)
        .map(({ id }) => id)
        .toSorted(),
    ).toEqual(alive.toSorted());
  });

  it("no avisa antes de las seis horas", () => {
    expect(remind(at("08:59"))).toEqual([]);
  });

  it("no avisa de una serie que ya ha empezado", () => {
    expect(remind(at("15:30")).map(({ match }) => match.side)).toEqual(["lower"]);
  });

  it("avisa al equipo que ya está en su serie aunque falte el rival", () => {
    const [upper] = remind(at("09:00"));
    const waiting = matches.map((match) =>
      match.id === upper!.match.id ? { ...match, teamBId: null } : match,
    );
    expect(remind(at("09:00"), waiting)[0]!.entryIds).toEqual([upper!.match.teamAId]);
  });

  it("no avisa de una serie con un descalificado", () => {
    const out = remind(at("09:00"))[0]!.entryIds[0];
    const teams = entries.map((entry) =>
      entry.id === out ? { ...entry, disqualifiedAt: "x" } : entry,
    );
    expect(remind(at("09:00"), matches, teams)).toHaveLength(1);
  });

  it("no avisa en un torneo de un día, sin empezar o acabado", () => {
    const now = at("09:00");
    expect(remind(now, matches, entries, { ...tournament, secondDayStartsAt: null })).toEqual([]);
    expect(remind(now, matches, entries, { ...tournament, format: "single_elim" })).toEqual([]);
    expect(remind(now, matches, entries, { ...tournament, status: "check_in" })).toEqual([]);
    expect(remind(now, matches, entries, { ...tournament, status: "finished" })).toEqual([]);
  });
});
