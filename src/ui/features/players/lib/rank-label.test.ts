import { describe, expect, it } from "vitest";
import { createTranslator } from "@/ui/i18n";
import { rankLabel, rankShortLabel } from "./rank-label";

describe("rankLabel", () => {
  it("names every rank with its division in both languages", () => {
    const es = createTranslator("es", "players");
    const en = createTranslator("en", "players");
    expect(rankLabel(es, "grand_champion_2")).toBe("Gran Campeón II");
    expect(rankLabel(en, "bronze_1")).toBe("Bronze I");
    expect(rankLabel(es, "supersonic_legend")).toBe("Supersonic Legend");
  });
});

describe("rankShortLabel", () => {
  it("abrevia cada rango como lo hace la comunidad", () => {
    expect(rankShortLabel("bronze_1")).toBe("B1");
    expect(rankShortLabel("platinum_2")).toBe("P2");
    expect(rankShortLabel("champion_3")).toBe("C3");
    expect(rankShortLabel("grand_champion_1")).toBe("GC1");
    expect(rankShortLabel("supersonic_legend")).toBe("SSL");
  });
});
