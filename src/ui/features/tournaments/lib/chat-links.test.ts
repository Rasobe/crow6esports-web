import { describe, expect, it } from "vitest";
import { splitLinks } from "./chat-links";

describe("splitLinks", () => {
  it("saca los enlaces del texto, sin la puntuación de la frase", () => {
    expect(splitLinks("Mirad https://medal.tv/clip?id=1, minuto 2.")).toEqual([
      { text: "Mirad ", isLink: false },
      { text: "https://medal.tv/clip?id=1", isLink: true },
      { text: ", minuto 2.", isLink: false },
    ]);
  });

  it("solo enlaza direcciones web", () => {
    expect(splitLinks("javascript:alert(1)")).toEqual([
      { text: "javascript:alert(1)", isLink: false },
    ]);
    expect(splitLinks("")).toEqual([]);
  });
});
