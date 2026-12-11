import { describe, expect, it } from "vitest";
import { createTranslator } from "@/ui/i18n";
import { rankLabel } from "./rank-label";

describe("rankLabel", () => {
  it("names every rank with its division in both languages", () => {
    const es = createTranslator("es", "players");
    const en = createTranslator("en", "players");
    expect(rankLabel(es, "grand_champion_2")).toBe("Gran Campeón II");
    expect(rankLabel(en, "bronze_1")).toBe("Bronze I");
    expect(rankLabel(es, "supersonic_legend")).toBe("Supersonic Legend");
  });
});
