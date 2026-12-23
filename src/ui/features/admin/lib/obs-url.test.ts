import { describe, expect, it } from "vitest";
import { obsUrl } from "./obs-url";

describe("obsUrl", () => {
  const url = "https://crow6.test/es/tournaments/copa/scene/podium";

  it("adds only the options chosen", () => {
    expect(obsUrl(url, { isVertical: false, isBare: false })).toBe(url);
    expect(obsUrl(url, { isVertical: true, isBare: false })).toBe(`${url}?layout=vertical`);
    expect(obsUrl(url, { isVertical: false, isBare: true })).toBe(`${url}?bare`);
    expect(obsUrl(url, { isVertical: true, isBare: true })).toBe(`${url}?layout=vertical&bare`);
  });
});
