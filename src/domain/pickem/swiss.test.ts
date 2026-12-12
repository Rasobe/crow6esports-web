import { describe, expect, it } from "vitest";
import type { PickemSeries } from "./pickem-series";
import { DEFAULT_SWISS_RULES } from "./pickem-stage";
import {
  buildSwissRound,
  isValidSwissPairing,
  lastSwissRound,
  pairSwissRound,
  swissQualified,
  swissRoundBlocker,
  swissPoolRecords,
  swissStandings,
} from "./swiss";

const teams = Array.from({ length: 16 }, (_, index) => ({ id: `t${index + 1}`, seed: index + 1 }));
const seedOf = (id: string) => Number(id.slice(1));

let nextId = 0;
const createId = () => `s${++nextId}`;

/** Juega una ronda: gana el mejor seed 3-1, salvo que `upsets` diga lo contrario. */
function play(round: PickemSeries[], upsets: ReadonlySet<string> = new Set()): PickemSeries[] {
  return round.map((item) => {
    const favourite = seedOf(item.teamAId!) < seedOf(item.teamBId!) ? item.teamAId! : item.teamBId!;
    const underdog = favourite === item.teamAId ? item.teamBId! : item.teamAId!;
    const winnerId = upsets.has(underdog) ? underdog : favourite;
    const aWins = winnerId === item.teamAId;
    return {
      ...item,
      status: "finished",
      winnerId,
      scoreA: aWins ? 3 : 1,
      scoreB: aWins ? 1 : 3,
    };
  });
}

function runSwiss() {
  let series: PickemSeries[] = [];
  for (;;) {
    const standings = swissStandings(teams, series, DEFAULT_SWISS_RULES);
    if (swissRoundBlocker(series, standings)) return { series, standings };
    const pairs = pairSwissRound(standings)!;
    const round = buildSwissRound("e", lastSwissRound(series) + 1, pairs, { bestOf: 5, createId });
    series = [...series, ...play(round)];
  }
}

describe("pairSwissRound", () => {
  it("opens with the best seed against the worst", () => {
    const pairs = pairSwissRound(swissStandings(teams, [], DEFAULT_SWISS_RULES));
    expect(pairs).toEqual([
      ["t1", "t16"],
      ["t2", "t15"],
      ["t3", "t14"],
      ["t4", "t13"],
      ["t5", "t12"],
      ["t6", "t11"],
      ["t7", "t10"],
      ["t8", "t9"],
    ]);
  });

  it("pairs teams with the same record", () => {
    const round1 = play(
      buildSwissRound("e", 1, pairSwissRound(swissStandings(teams, [], DEFAULT_SWISS_RULES))!, {
        bestOf: 5,
        createId,
      }),
    );
    const standings = swissStandings(teams, round1, DEFAULT_SWISS_RULES);
    const record = new Map(standings.map((r) => [r.teamId, `${r.wins}-${r.losses}`]));
    for (const [a, b] of pairSwissRound(standings)!) expect(record.get(a)).toBe(record.get(b));
  });

  it("runs a full 16 team swiss in 5 rounds and 33 series without rematches", () => {
    const { series, standings } = runSwiss();
    expect(lastSwissRound(series)).toBe(5);
    expect(series).toHaveLength(33);
    const matchups = series.map((item) => [item.teamAId, item.teamBId].sort().join("-"));
    expect(new Set(matchups).size).toBe(matchups.length);
    const qualified = swissQualified(standings);
    expect(qualified).toHaveLength(8);
    expect(qualified.every((r) => r.wins === 3)).toBe(true);
    // 3-0 primero, luego 3-1 y 3-2
    expect(qualified.map((r) => r.losses)).toEqual([...qualified.map((r) => r.losses)].sort());
    expect(qualified[0].teamId).toBe("t1");
    expect(standings.filter((r) => r.status === "eliminated")).toHaveLength(8);
  });

  it("avoids a rematch when the pool allows it", () => {
    const standings = swissStandings(
      teams.slice(0, 4),
      [
        {
          ...buildSwissRound("e", 1, [["t1", "t4"]], { bestOf: 5, createId })[0],
          status: "finished",
          winnerId: "t1",
          scoreA: 3,
          scoreB: 0,
        },
        {
          ...buildSwissRound("e", 1, [["t2", "t3"]], { bestOf: 5, createId })[0],
          status: "finished",
          winnerId: "t3",
          scoreA: 0,
          scoreB: 3,
        },
      ],
      DEFAULT_SWISS_RULES,
    );
    // 1-0: t1 y t3; 0-1: t2 y t4. Nadie repite
    expect(pairSwissRound(standings)).toEqual([
      ["t1", "t3"],
      ["t2", "t4"],
    ]);
  });
});

describe("swissStandings", () => {
  it("orders by record, then game difference, then seed", () => {
    const round = buildSwissRound(
      "e",
      1,
      [
        ["t1", "t2"],
        ["t3", "t4"],
      ],
      { bestOf: 5, createId },
    );
    const played: PickemSeries[] = [
      { ...round[0], status: "finished", winnerId: "t1", scoreA: 3, scoreB: 2 },
      { ...round[1], status: "finished", winnerId: "t4", scoreA: 0, scoreB: 3 },
    ];
    const standings = swissStandings(teams.slice(0, 4), played, DEFAULT_SWISS_RULES);
    expect(standings.map((r) => [r.teamId, r.wins, r.losses, r.gameDiff])).toEqual([
      ["t4", 1, 0, 3],
      ["t1", 1, 0, 1],
      ["t2", 0, 1, -1],
      ["t3", 0, 1, -3],
    ]);
  });

  it("ignores series without a result for the record", () => {
    const round = buildSwissRound("e", 1, [["t1", "t2"]], { bestOf: 5, createId });
    const standings = swissStandings(teams.slice(0, 2), round, DEFAULT_SWISS_RULES);
    expect(standings.every((r) => r.wins === 0 && r.losses === 0)).toBe(true);
    expect(standings[0].opponents).toEqual(["t2"]);
  });
});

describe("swissRoundBlocker", () => {
  it("waits until the current round is fully played", () => {
    const round = buildSwissRound("e", 1, [["t1", "t2"]], { bestOf: 5, createId });
    const standings = swissStandings(teams.slice(0, 2), round, DEFAULT_SWISS_RULES);
    expect(swissRoundBlocker(round, standings)).toBe("round_unfinished");
  });

  it("stops when no team is left alive", () => {
    const { series, standings } = runSwiss();
    expect(swissRoundBlocker(series, standings)).toBe("swiss_finished");
  });

  it("refuses an odd number of teams alive", () => {
    const standings = swissStandings(teams.slice(0, 3), [], DEFAULT_SWISS_RULES);
    expect(swissRoundBlocker([], standings)).toBe("odd_teams");
  });
});

describe("isValidSwissPairing", () => {
  const standings = swissStandings(teams.slice(0, 4), [], DEFAULT_SWISS_RULES);

  it("accepts every alive team exactly once", () => {
    expect(
      isValidSwissPairing(
        [
          ["t1", "t3"],
          ["t4", "t2"],
        ],
        standings,
      ),
    ).toBe(true);
  });

  it("rejects missing, repeated or unknown teams", () => {
    expect(isValidSwissPairing([["t1", "t2"]], standings)).toBe(false);
    expect(
      isValidSwissPairing(
        [
          ["t1", "t1"],
          ["t3", "t4"],
        ],
        standings,
      ),
    ).toBe(false);
    expect(
      isValidSwissPairing(
        [
          ["t1", "t2"],
          ["t3", "t9"],
        ],
        standings,
      ),
    ).toBe(false);
  });
});

describe("swissPoolRecords", () => {
  it("gives each series the record its teams bring into the round", () => {
    const { series } = runSwiss();
    const records = swissPoolRecords(series);
    const round1 = series.filter((item) => item.round === 1);
    expect(round1.every((item) => records.get(item.id)?.wins === 0)).toBe(true);
    const round3 = series.filter((item) => item.round === 3).map((item) => records.get(item.id));
    expect(round3).toContainEqual({ wins: 2, losses: 0 });
    expect(round3).toContainEqual({ wins: 1, losses: 1 });
    expect(round3).toContainEqual({ wins: 0, losses: 2 });
    const round5 = series.filter((item) => item.round === 5).map((item) => records.get(item.id));
    expect(round5.every((record) => record?.wins === 2 && record.losses === 2)).toBe(true);
  });
});
