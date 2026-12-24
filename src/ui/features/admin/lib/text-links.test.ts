import { describe, expect, it } from "vitest";
import { textParts } from "./text-links";

describe("textParts", () => {
  it("links the addresses and keeps the text around them", () => {
    expect(textParts("Mi canal: https://twitch.tv/crow6, y youtube.com/@crow6.")).toEqual([
      { text: "Mi canal: " },
      { text: "https://twitch.tv/crow6", href: "https://twitch.tv/crow6" },
      { text: ", y " },
      { text: "youtube.com/@crow6", href: "https://youtube.com/@crow6" },
      { text: "." },
    ]);
  });

  it("never links other protocols, emails or plain text", () => {
    for (const text of ["javascript:alert(1)", "yo@crow6.com", "Juego 24/7 y ya. Fin"]) {
      expect(textParts(text)).toEqual([{ text }]);
    }
  });
});
