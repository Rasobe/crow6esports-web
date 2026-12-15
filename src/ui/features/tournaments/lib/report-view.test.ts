import { describe, expect, it } from "vitest";
import type { MatchReport } from "@/domain/tournaments/match-report";
import { reportFormState } from "./report-view";

const report = (slot: "a" | "b", evidenceFile: string | null = null) =>
  ({ slot, games: [{ a: 1, b: 0 }], evidenceFile, reportedAt: "2027-01-01" }) as MatchReport;

describe("reportFormState", () => {
  it("pide poner el resultado si nadie lo ha hecho", () => {
    expect(reportFormState([], "a").key).toBe("open");
  });

  it("deja corregir el propio o discutir el del rival", () => {
    expect(reportFormState([report("a")], "a").key).toBe("edit");
    expect(reportFormState([report("b")], "a").key).toBe("disagree");
  });

  it("pide la prueba si no coinciden y aún no la han mandado", () => {
    const state = reportFormState([report("a"), report("b", "x.jpg")], "a");
    expect(state).toMatchObject({ lacksEvidence: true, key: "add_evidence" });
    expect(reportFormState([report("a", "y.replay"), report("b")], "a").key).toBe("edit");
  });
});
