import { describe, expect, it } from "vitest";
import { TOURNAMENT_LOGO_MAX_SIDE } from "@/domain/tournaments/tournament-logo";
import { opaqueBox, sponsoredLayout, sponsorInk } from "./sponsored-logo";

const rgba = (...pixels: number[][]) => new Uint8ClampedArray(pixels.flat());
const CLEAR = [0, 0, 0, 0];

describe("sponsoredLayout", () => {
  it.each([
    ["a wide brand", { width: 2000, height: 1334 }, { width: 900, height: 120 }],
    ["a square brand", { width: 2000, height: 1334 }, { width: 400, height: 400 }],
    ["a tall tournament logo", { width: 300, height: 1500 }, { width: 900, height: 120 }],
    ["a very wide tournament logo", { width: 3000, height: 200 }, { width: 200, height: 600 }],
  ])("keeps %s inside its block and the image within the limit", (_, logo, brand) => {
    const { width, height, block, sponsor, border } = sponsoredLayout(logo, brand);
    expect(Math.max(width, height)).toBeLessThanOrEqual(TOURNAMENT_LOGO_MAX_SIDE);
    expect(block.x + block.width + border).toBeLessThanOrEqual(width);
    expect(block.y + block.height + border).toBeLessThanOrEqual(height);
    expect(sponsor.x).toBeGreaterThan(block.x);
    expect(sponsor.x + sponsor.width).toBeLessThan(block.x + block.width - block.skew / 2);
    expect(sponsor.y).toBeGreaterThan(block.y);
    expect(sponsor.y + sponsor.height).toBeLessThan(block.y + block.height);
  });
});

describe("sponsorInk", () => {
  const size = { width: 3, height: 3 };
  const BLUE = [0, 102, 255, 255];
  const RED = [230, 0, 40, 255];
  const PAPER = [255, 255, 255, 255];
  const NAVY = [20, 20, 60, 255];
  const drawing = (ground: number[], ...ink: number[][]) => {
    const [a, b = a, c = a] = ink as [number[], number[]?, number[]?];
    return rgba(ground, a, ground, b, c, a, ground, b, ground);
  };

  it.each([
    ["transparent", CLEAR],
    ["white", PAPER],
  ])("turns a single-colour brand on a %s background white", (_, ground) => {
    const { background, mask } = sponsorInk(drawing(ground, BLUE), size);
    expect(background).toBe("rgb(0 0 0)");
    expect([...mask!]).toEqual([0, 255, 0, 255, 255, 255, 0, 255, 0]);
  });

  it("keeps the colours of the others on their own background", () => {
    expect(sponsorInk(drawing(PAPER, BLUE, RED), size)).toEqual({
      background: "rgb(255 255 255)",
      mask: null,
    });
  });

  it("picks the background that lets a transparent brand be seen", () => {
    expect(sponsorInk(drawing(CLEAR, NAVY, RED), size).background).toBe("rgb(255 255 255)");
    expect(sponsorInk(drawing(CLEAR, PAPER, RED), size).background).toBe("rgb(0 0 0)");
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
