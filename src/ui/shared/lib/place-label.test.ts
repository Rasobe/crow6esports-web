import { describe, expect, it } from "vitest";
import { placeLabel } from "./place-label";

describe("placeLabel", () => {
  it("escribe el puesto en cada idioma", () => {
    expect(placeLabel("es", 1)).toBe("1.º");
    expect(placeLabel("en", 1)).toBe("1st");
    expect(placeLabel("en", 2)).toBe("2nd");
    expect(placeLabel("en", 3)).toBe("3rd");
    expect(placeLabel("en", 11)).toBe("11th");
    expect(placeLabel("en", 22)).toBe("22nd");
  });

  it("une los puestos compartidos", () => {
    expect(placeLabel("es", 3, 4)).toBe("3.º–4.º");
    expect(placeLabel("en", 5, 8)).toBe("5th–8th");
    expect(placeLabel("es", 2, 2)).toBe("2.º");
  });
});
