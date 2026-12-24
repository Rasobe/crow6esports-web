import { describe, expect, it } from "vitest";
import { TOURNAMENT_LOGO_MAX_SIDE } from "@/domain/tournaments/tournament-logo";
import { opaqueBox, plateColor, sponsoredLayout } from "./sponsored-logo";

const rgba = (...pixels: number[][]) => new Uint8ClampedArray(pixels.flat());
const CLEAR = [0, 0, 0, 0];

describe("sponsoredLayout", () => {
  it.each([
    ["a wide brand", { width: 2000, height: 1334 }, { width: 900, height: 120 }],
    ["a square brand", { width: 2000, height: 1334 }, { width: 400, height: 400 }],
    ["a tall tournament logo", { width: 300, height: 1500 }, { width: 900, height: 120 }],
    ["a very wide tournament logo", { width: 3000, height: 200 }, { width: 200, height: 600 }],
  ])("keeps %s inside its plate and the image within the limit", (_, logo, brand) => {
    const { width, height, plate, sponsor, logo: placed } = sponsoredLayout(logo, brand);
    expect(Math.max(width, height)).toBeLessThanOrEqual(TOURNAMENT_LOGO_MAX_SIDE);
    expect(plate.x).toBeGreaterThanOrEqual(0);
    expect(plate.x + plate.width).toBeLessThanOrEqual(width);
    expect(sponsor.x).toBeGreaterThanOrEqual(plate.x + plate.skew);
    expect(sponsor.x + sponsor.width).toBeLessThanOrEqual(plate.x + plate.width - plate.skew);
    expect(sponsor.y).toBeGreaterThanOrEqual(placed.height);
    expect(sponsor.y + sponsor.height).toBeLessThan(plate.y + plate.height);
  });
});

describe("plateColor", () => {
  it("contrasts with a transparent brand", () => {
    expect(plateColor(rgba(CLEAR, [250, 250, 250, 255]))).toBe("rgb(0 0 0)");
    expect(plateColor(rgba(CLEAR, [20, 20, 90, 255]))).toBe("rgb(255 255 255)");
  });

  it("continues the background that the image already has", () => {
    expect(plateColor(rgba([230, 0, 40, 255], [255, 255, 255, 255]))).toBe("rgb(230 0 40)");
  });
});

describe("opaqueBox", () => {
  it("cuts the transparent margins", () => {
    const pixels = rgba(CLEAR, CLEAR, CLEAR, CLEAR, CLEAR, [1, 1, 1, 255]);
    expect(opaqueBox(pixels, { width: 3, height: 2 })).toEqual({ x: 2, y: 1, width: 1, height: 1 });
  });

  it("finds nothing in an empty image", () => {
    expect(opaqueBox(rgba(CLEAR), { width: 1, height: 1 })).toBeNull();
  });
});
