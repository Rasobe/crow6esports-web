import { describe, expect, it } from "vitest";
import { obsSources } from "./obs-sources";

const absolute = (path: string) => `https://crow6.test/es${path}`;

describe("obsSources", () => {
  const [game, scenes] = obsSources("copa", absolute);

  it("lists the in-game sources, already transparent and with a horizontal bracket", () => {
    expect(game).toEqual({
      id: "game",
      hasBackground: false,
      sources: [
        {
          id: "scorebug",
          url: "https://crow6.test/es/tournaments/copa/scorebug",
          hasVertical: true,
        },
        {
          id: "bracket",
          url: "https://crow6.test/es/tournaments/copa/overlay",
          hasVertical: false,
        },
      ],
    });
  });

  it("offers every scene once, with a background that can be removed", () => {
    expect(scenes?.hasBackground).toBe(true);
    expect(scenes?.sources.map(({ id }) => id)).toEqual(["starting", "brb", "next", "podium"]);
    expect(scenes?.sources[3]?.url).toBe("https://crow6.test/es/tournaments/copa/scene/podium");
  });
});
