import { describe, expect, it } from "vitest";
import { obsSources } from "./obs-sources";

const absolute = (path: string) => `https://crow6.test/es${path}`;

describe("obsSources", () => {
  const [game, scenes, bareScenes] = obsSources("copa", absolute);

  it("lists the in-game sources with a vertical scorebug and a horizontal bracket", () => {
    expect(game?.sources).toEqual([
      {
        id: "scorebug",
        horizontal: "https://crow6.test/es/tournaments/copa/scorebug",
        vertical: "https://crow6.test/es/tournaments/copa/scorebug?layout=vertical",
      },
      {
        id: "bracket",
        horizontal: "https://crow6.test/es/tournaments/copa/overlay",
        vertical: null,
      },
    ]);
  });

  it("offers every scene in both formats", () => {
    expect(scenes?.sources.map(({ id }) => id)).toEqual(["starting", "brb", "next", "podium"]);
    expect(scenes?.sources[3]?.vertical).toBe(
      "https://crow6.test/es/tournaments/copa/scene/podium?layout=vertical",
    );
  });

  it("offers them again without their background", () => {
    expect(bareScenes?.sources).toHaveLength(4);
    expect(bareScenes?.sources[3]).toEqual({
      id: "podium",
      horizontal: "https://crow6.test/es/tournaments/copa/scene/podium?bare",
      vertical: "https://crow6.test/es/tournaments/copa/scene/podium?layout=vertical&bare",
    });
  });
});
