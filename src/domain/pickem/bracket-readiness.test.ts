import { describe, expect, it } from "vitest";
import { bracketReadiness } from "./bracket-readiness";

const series = (
  id: string,
  status: "pending" | "live" | "finished",
  startsAt: string | null,
  teams = true,
) => ({ id, status, startsAt, teamAId: teams ? "a" : null, teamBId: teams ? "b" : null });

describe("bracketReadiness", () => {
  it("cuenta lo que falta para abrir el cuadro", () => {
    const result = bracketReadiness(
      [
        series("1", "finished", "2026-12-24T15:00:00Z"),
        series("2", "live", "2026-12-24T17:00:00Z"),
        series("3", "pending", null),
        series("4", "pending", null, false),
      ],
      [{ seriesId: "1" }, { seriesId: "2" }],
    );
    expect(result).toEqual({
      total: 4,
      finished: 1,
      live: 1,
      withoutTime: 2,
      ready: 2,
      withoutAi: 1,
    });
  });
});
