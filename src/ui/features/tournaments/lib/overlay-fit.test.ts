import { describe, expect, it } from "vitest";
import { fitOverlay } from "./overlay-fit";

const frame = { width: 1872, height: 1032 };

describe("fitOverlay", () => {
  it("ensancha las rondas con lo que sobra y deja el cuadro centrado", () => {
    const fit = fitOverlay(frame, { width: 1272, height: 1091 }, { count: 4, width: 288 })!;
    expect(fit.scale).toBeCloseTo(0.946, 3);
    expect(fit.roundWidth).toBe(432);
    const width = (1272 + 4 * (fit.roundWidth - 288)) * fit.scale;
    expect(fit.x * 2 + width).toBeCloseTo(frame.width);
    expect(fit.x).toBeGreaterThanOrEqual(0);
  });

  it("no pasa del ancho de la fuente", () => {
    const fit = fitOverlay(frame, { width: 1600, height: 1000 }, { count: 5, width: 288 })!;
    expect((1600 + 5 * (fit.roundWidth - 288)) * fit.scale).toBeLessThanOrEqual(frame.width);
    expect(fit.x).toBeGreaterThanOrEqual(0);
  });

  it("centra a lo alto si lo que limita es el ancho", () => {
    const fit = fitOverlay(frame, { width: 3744, height: 1000 }, { count: 9, width: 288 })!;
    expect(fit).toEqual({ x: 0, y: 266, scale: 0.5, roundWidth: 288 });
  });

  it("centra la clasificación del suizo, que no tiene rondas", () => {
    const fit = fitOverlay(frame, { width: 544, height: 1032 }, { count: 0, width: 0 });
    expect(fit).toEqual({ x: 664, y: 0, scale: 1, roundWidth: 0 });
  });

  it("espera a que haya algo que medir", () => {
    expect(fitOverlay(frame, { width: 0, height: 0 }, { count: 0, width: 0 })).toBeNull();
  });
});
