import { describe, expect, it } from "vitest";
import type { AiPrediction } from "@/domain/pickem/ai-prediction";
import { applySeriesResult } from "@/domain/pickem/bracket-advance";
import { buildBracket } from "@/domain/pickem/bracket-builder";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import { buildLiveBracket, pickFeaturedEvent } from "./live-bracket";

const event = (overrides: Partial<PickemEvent>): PickemEvent => ({
  id: "event",
  slug: "kickoff",
  name: "Kick-Off",
  startsOn: "2027-03-04",
  endsOn: "2027-03-07",
  format: "double_elim",
  status: "open",
  season: 2027,
  ...overrides,
});

const teams: PickemTeam[] = Array.from({ length: 8 }, (_, index) => ({
  id: `t${index + 1}`,
  eventId: "event",
  name: `Team ${index + 1}`,
  logoUrl: null,
  region: "EU",
  seed: index + 1,
  players: ["a", "b", "c"],
}));

function playedBracket() {
  let next = 0;
  let series: PickemSeries[] = buildBracket("event", teams, {
    format: "double_elim",
    bestOf: { upper: 5, lower: 5, final: 7 },
    createId: () => `s${++next}`,
  });
  const play = (id: string, scoreA: number, scoreB: number) => {
    const outcome = applySeriesResult(series, id, { scoreA, scoreB });
    if (!outcome.ok) throw new Error(outcome.error);
    const changed = new Map(outcome.changed.map((item) => [item.id, item]));
    series = series.map((item) => changed.get(item.id) ?? item);
  };
  const [first, second] = series.filter((item) => item.side === "upper" && item.round === 1);
  play(first!.id, 3, 1);
  play(second!.id, 0, 3);
  return { series, first: first!, second: second! };
}

const pick = (
  seriesId: string,
  winnerId: string,
  scoreA: number,
  scoreB: number,
): AiPrediction => ({
  seriesId,
  winnerId,
  scoreA,
  scoreB,
  confidence: 60,
  reason: { es: "Motivo", en: "Reason" },
});

describe("pickFeaturedEvent", () => {
  it("prefers the live event, then the open one, then the latest finished", () => {
    const finished = event({ id: "old", status: "finished", startsOn: "2026-01-01" });
    const latest = event({ id: "new", status: "finished", startsOn: "2026-06-01" });
    const open = event({ id: "open", status: "open" });
    const live = event({ id: "live", status: "live" });

    expect(pickFeaturedEvent([finished, open, live])?.id).toBe("live");
    expect(pickFeaturedEvent([finished, open])?.id).toBe("open");
    expect(pickFeaturedEvent([finished, latest])?.id).toBe("new");
  });

  it("never shows a draft", () => {
    expect(pickFeaturedEvent([event({ status: "draft" })])).toBeNull();
  });
});

describe("buildLiveBracket", () => {
  it("counts the AI hits and exact scores", () => {
    const { series, first, second } = playedBracket();
    const picks = [pick(first.id, first.teamAId!, 3, 1), pick(second.id, second.teamAId!, 3, 0)];

    const live = buildLiveBracket(event({}), teams, series, picks);

    expect(live.ai).toEqual({ hits: 1, decided: 2, exact: 1, predicted: 2 });
    const firstView = live.sides[0]!.rounds[0]!.series.find((item) => item.id === first.id);
    expect(firstView?.aiHit).toBe(true);
  });

  it("hides the AI counter when there are no predictions", () => {
    const { series } = playedBracket();
    expect(buildLiveBracket(event({}), teams, series, []).ai).toBeNull();
  });

  it("groups the series by side and marks the last round of each", () => {
    const { series } = playedBracket();
    const live = buildLiveBracket(event({}), teams, series, []);

    expect(live.sides.map((side) => side.side)).toEqual(["upper", "lower", "final"]);
    expect(live.sides[0]!.rounds.map((round) => round.isLast)).toEqual([false, false, true]);
    expect(Object.keys(live.teams)).toHaveLength(8);
  });
});
