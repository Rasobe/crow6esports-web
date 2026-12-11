import { describe, expect, it, vi } from "vitest";
import {
  buildTeams,
  createLiquipediaTournamentSource,
  pageTitleFrom,
  parseActiveSquad,
  parseParticipants,
  parseSeeding,
} from "./liquipedia-tournament-source";

const EVENT_PAGE = `==Participants==
{{TeamParticipants|showplayerinfo=true
|{{Opponent|Gentle Mates
  |players={{Persons
    |{{Person|Atow}}
    |{{Person|Vatira}}
    |{{Person|zen}}
    |{{Person|Ferra|role=coach|type=staff}}
  }}
  |qualification={{Qualification|method=invite|text=Partner Program}}
}}
|{{Opponent|NRG
  |players={{Persons
    |{{Person|2Piece}}
    |{{Person|Mizu|status=sub}}
    |{{Person|frosty}}
    |{{Person|Wahvey}}
  }}
}}
|{{Opponent|Team Falcons|import=true}}
}}
===Seeding===
{{RLCSSeedingTable
|seed1=Middle East & North Africa |seed1_overall=1 |seed1_regional=MENA1 |seed1_team=Team Falcons |seed1_group=
|seed2=Europe |seed2_overall=2 |seed2_regional=EU1 |seed2_team=GM |seed2_group=
|seed3=North America |seed3_overall=3 |seed3_regional=NA1 |seed3_team=NRG |seed3_group=
}}`;

const TEAM_PAGE = `{{Squad|status=active
|{{Person |flag=sa|id=Rw9|name=Saleh|joindate=2023-12-09<ref name="twins"/>}}
|{{Person |flag=sa|id=Kiileerrz|name=Yazeed}}
|{{Person |flag=ma|id=dralii|name=Samy}}
|{{Person |flag=sa|id=d7oom-24|name=Abdulrahman|role=Coach}}
}}
{{Squad|status=former
|{{Person |id=Old}}
}}`;

describe("Liquipedia parsing", () => {
  it("only accepts Rocket League pages on Liquipedia", () => {
    expect(
      pageTitleFrom("https://liquipedia.net/rocketleague/Rocket_League_Championship_Series/2027"),
    ).toBe("Rocket League Championship Series/2027");
    expect(pageTitleFrom("https://liquipedia.net/dota2/Something")).toBeNull();
    expect(pageTitleFrom("https://evil.example/rocketleague/x")).toBeNull();
    expect(pageTitleFrom("https://liquipedia.net/rocketleague/Special:Random")).toBeNull();
  });

  it("reads players without staff, starters before the sub", () => {
    expect(parseParticipants(EVENT_PAGE)).toEqual([
      { name: "Gentle Mates", players: ["Atow", "Vatira", "zen"], imported: false },
      { name: "NRG", players: ["2Piece", "frosty", "Wahvey", "Mizu"], imported: false },
      { name: "Team Falcons", players: [], imported: true },
    ]);
  });

  it("reads seeds and short regions", () => {
    expect(parseSeeding(EVENT_PAGE).get("NRG")).toEqual({ seed: 3, region: "NA" });
  });

  it("reads the active squad of a team page", () => {
    expect(parseActiveSquad(TEAM_PAGE)).toEqual(["Rw9", "Kiileerrz", "dralii"]);
  });

  it("matches seeding names through Liquipedia redirects", () => {
    const teams = buildTeams(
      parseParticipants(EVENT_PAGE),
      parseSeeding(EVENT_PAGE),
      new Map([["team falcons", ["Rw9", "Kiileerrz", "dralii"]]]),
      (name) => (name === "GM" ? "Gentle Mates" : name),
    );
    expect(teams.map((team) => [team.name, team.seed, team.region])).toEqual([
      ["Gentle Mates", 2, "EU"],
      ["NRG", 3, "NA"],
      ["Team Falcons", 1, "MENA"],
    ]);
  });
});

describe("Liquipedia source", () => {
  const apiPage = (title: string, content: string) => ({
    title,
    revisions: [{ slots: { main: { content } } }],
  });

  it("asks once for the event and once for imported squads and redirects", async () => {
    vi.useFakeTimers();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ query: { pages: [apiPage("RLCS/Kick-Off", EVENT_PAGE)] } }),
      )
      .mockResolvedValueOnce(
        Response.json({
          query: {
            redirects: [{ from: "GM", to: "Gentle Mates" }],
            pages: [apiPage("Team Falcons", TEAM_PAGE), apiPage("Gentle Mates", "")],
          },
        }),
      );
    const pending = createLiquipediaTournamentSource(fetcher).fetchTeams(
      "https://liquipedia.net/rocketleague/RLCS/Kick-Off",
    );
    await vi.runAllTimersAsync();
    const teams = await pending;
    vi.useRealTimers();

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(String(fetcher.mock.calls[0]![1].headers["User-Agent"])).toContain("Crow6");
    expect(teams?.find((team) => team.name === "Gentle Mates")?.seed).toBe(2);
    expect(teams?.find((team) => team.name === "Team Falcons")?.players).toHaveLength(3);
  });

  it("does not call Liquipedia for other addresses", async () => {
    const fetcher = vi.fn();
    expect(await createLiquipediaTournamentSource(fetcher).fetchTeams("https://x.com")).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
