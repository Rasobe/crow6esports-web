import { describe, expect, it, vi } from "vitest";
import {
  bracketForecast,
  bracketToPredict,
  type BracketPredictor,
} from "@/domain/tournaments/bracket-prediction";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  applyTournamentResult,
  buildTournamentBracket,
  type TournamentMatch,
} from "@/domain/tournaments/tournament-bracket";
import type { Tournament } from "@/domain/tournaments/tournament";
import { predictBracket } from "./predict-bracket";

const tournament = {
  id: "t",
  mode: "3v3",
  bestOf: { upper: 5, lower: 5, final: 7, swiss: 5 },
  grandFinalReset: true,
  maxRank: null,
  registrationClosesAt: null,
  secondDayStartsAt: null,
  finishedAt: null,
  dataPurgedAt: null,
  logo: null,
} as Tournament;
const entries = ["a", "b", "c", "d"].map((id, index) => ({
  id,
  seed: index + 1,
  players: [
    { isStarter: true, rank: "champion_1" },
    { isStarter: true, rank: null },
    { isStarter: false, rank: "bronze_1" },
  ],
}));

function bracket(): TournamentMatch[] {
  let next = 0;
  return buildTournamentBracket(
    tournament,
    "double_elim",
    entries.map(({ id, seed }) => ({ id, seed })),
    () => `m${++next}`,
  );
}

/** Pasa siempre el mejor seed. */
function favourites(matches: TournamentMatch[]): Map<string, string> {
  const outcomes = new Map<string, { winner: string; loser: string }>();
  for (const { id, slots } of bracketToPredict(matches)) {
    const [winner, loser] = [slots.a, slots.b]
      .map((slot) => ("teamId" in slot ? slot.teamId : outcomes.get(slot.seriesId)![slot.outcome]))
      .sort() as [string, string];
    outcomes.set(id, { winner, loser });
  }
  return new Map([...outcomes].map(([id, { winner }]) => [id, winner]));
}

function setup(matches: TournamentMatch[], picks: Map<string, string> | Error) {
  const saveAiPicks = vi.fn(async () => true);
  const repository = {
    listEntries: async () => entries,
    listMatches: async () => matches,
    saveAiPicks,
  } as unknown as TournamentAdminRepository;
  const predict = vi.fn<BracketPredictor["predict"]>(async () => {
    if (picks instanceof Error) throw picks;
    return picks;
  });
  return { saveAiPicks, predict, run: () => predictBracket(repository, { predict }, tournament) };
}

const withPicks = (matches: TournamentMatch[]) => {
  const picks = favourites(matches);
  return matches.map((match) => ({ ...match, aiWinnerId: picks.get(match.id) ?? null }));
};

describe("predictBracket", () => {
  it("guarda el cuadro entero, sin la segunda final", async () => {
    const matches = bracket();
    const picks = favourites(matches);
    const { run, saveAiPicks, predict } = setup(matches, picks);
    expect(await run()).toEqual({ ok: true });
    expect(saveAiPicks).toHaveBeenCalledWith("t", picks);
    expect(picks.size).toBe(matches.length - 1);
    expect(predict.mock.calls[0]![0]).toMatchObject({
      format: "double_elim",
      teams: [{ id: "a", seed: 1, ranks: ["champion_1"] }, {}, {}, {}],
    });
  });

  it("rechaza una predicción que se contradice o a la que le falta un partido", async () => {
    const matches = bracket();
    const final = matches.find((match) => match.side === "final")!;
    const broken = favourites(matches).set(final.id, "d");
    const missing = favourites(matches);
    missing.delete(final.id);
    for (const picks of [broken, missing]) {
      const { run, saveAiPicks } = setup(matches, picks);
      expect(await run()).toEqual({ ok: false, error: "ai_invalid" });
      expect(saveAiPicks).not.toHaveBeenCalled();
    }
  });

  it("no se rehace ni se pide con el cuadro empezado", async () => {
    const matches = bracket();
    const started = matches.map((match, index) =>
      index === 0 ? { ...match, scoreA: 3, scoreB: 0 } : match,
    );
    for (const locked of [withPicks(matches), started, []]) {
      const { run, predict } = setup(locked, new Map());
      expect(await run()).toEqual({ ok: false, error: "ai_locked" });
      expect(predict).not.toHaveBeenCalled();
    }
  });

  it("devuelve el fallo de la IA sin lanzarlo", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { run } = setup(bracket(), new Error("timeout"));
    expect(await run()).toEqual({ ok: false, error: "ai_failed" });
    log.mockRestore();
  });
});

describe("bracketForecast", () => {
  it("no hay sin predicción", () => {
    expect(bracketForecast(bracket())).toBeNull();
  });

  it("cuenta los aciertos, y la final por quien gana el torneo", () => {
    let matches = withPicks(bracket());
    expect(bracketForecast(matches)).toEqual({ championId: "a", hits: 0, decided: 0 });

    /** Gana el mejor seed, salvo en la primera final. */
    const playNext = (favouriteWins: boolean) => {
      const match = matches.find((m) => m.status === "pending" && m.teamAId && m.teamBId)!;
      const aWins = match.teamAId! < match.teamBId! === favouriteWins;
      const wins = (match.bestOf + 1) / 2;
      const score = aWins ? { scoreA: wins, scoreB: 0 } : { scoreA: 0, scoreB: wins };
      const result = applyTournamentResult(matches, match.id, score);
      if (!result.ok) throw new Error(result.error);
      const changed = new Map(result.changed.map((item) => [item.id, item]));
      matches = matches.map((item) => changed.get(item.id) ?? item);
      return match;
    };
    while (matches.some((match) => match.side !== "final" && match.status === "pending")) {
      playNext(true);
    }
    const before = bracketForecast(matches)!;
    expect(before.hits).toBe(before.decided);

    expect(playNext(false).side).toBe("final");
    // Falta la segunda final: la final aún no cuenta
    expect(bracketForecast(matches)).toEqual(before);
    playNext(true);
    expect(bracketForecast(matches)).toEqual({
      championId: "a",
      hits: before.hits + 1,
      decided: before.decided + 1,
    });
  });
});
