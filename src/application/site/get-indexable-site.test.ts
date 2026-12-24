import { describe, expect, it } from "vitest";
import type { Article } from "@/domain/news/article";
import type { ArticleRepository } from "@/domain/news/article.repository";
import type { ClubMatchRepository } from "@/domain/matches/club-match.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import { getIndexableSite } from "./get-indexable-site";

const ROUTES = {
  live: ["/", "/matches", "/community", "/tournaments", "/news", "/guides"],
  matches: "/matches",
  players: "/community",
  guides: "/guides",
  tournaments: "/tournaments",
  hallOfFame: "/tournaments/hall-of-fame",
  pickem: "/predictions",
};

const sources = (pickem: Partial<PickemRepository>, tournaments: Partial<Tournament>[] = []) => ({
  articles: { findAll: async () => [] } as unknown as ArticleRepository,
  guides: { findAll: async () => [] } as unknown as ArticleRepository,
  matches: { findAll: async () => [] } as unknown as ClubMatchRepository,
  pickem: () => pickem as PickemRepository,
  tournaments: () => ({ listPublic: async () => tournaments }) as unknown as TournamentDirectory,
});

const copa: Partial<Tournament> = {
  slug: "copa-huesca",
  name: "Copa Huesca",
  mode: "3v3",
  format: "double_elim",
  startsAt: "2027-01-16T17:00:00.000Z",
};

describe("getIndexableSite", () => {
  it("leaves out the pages in noindex: no matches, players and tournaments", async () => {
    const site = await getIndexableSite(sources({ listEvents: async () => [] }), ROUTES);
    expect(site.routes).toEqual(["/", "/news"]);
  });

  it("offers the tournaments page and each public tournament once there is one", async () => {
    const site = await getIndexableSite(sources({ listEvents: async () => [] }, [copa]), ROUTES);
    expect(site.routes).toEqual(["/", "/tournaments", "/news"]);
    expect(site.tournaments).toEqual([
      {
        route: "/tournaments/copa-huesca",
        name: "Copa Huesca",
        mode: "3v3",
        format: "double_elim",
        startsAt: "2027-01-16T17:00:00.000Z",
      },
    ]);
  });

  it("offers the hall of fame once a public tournament has finished", async () => {
    const finished = { ...copa, status: "finished" as const };
    const site = await getIndexableSite(
      sources({ listEvents: async () => [] }, [finished]),
      ROUTES,
    );
    expect(site.routes).toEqual(["/", "/tournaments", "/news", "/tournaments/hall-of-fame"]);
  });

  it("offers a promotion page only once its tournament is public", async () => {
    const routes = { ...ROUTES, promos: [{ slug: "crow-cup", route: "/crow-cup" }] };
    const pickem = { listEvents: async () => [] };
    const before = await getIndexableSite(sources(pickem, [copa]), routes);
    expect(before.routes).not.toContain("/crow-cup");
    const after = await getIndexableSite(sources(pickem, [{ ...copa, slug: "crow-cup" }]), routes);
    expect(after.routes).toContain("/crow-cup");
  });

  it("offers each guide without a guides page", async () => {
    const guides: ArticleRepository = {
      findAll: async () => [{ slug: "tryouts", date: new Date("2026-12-23") } as Article],
    };
    const site = await getIndexableSite(
      { ...sources({ listEvents: async () => [] }), guides },
      ROUTES,
    );
    expect(site.routes).toEqual(["/", "/news"]);
    expect(site.guides.map(({ slug }) => slug)).toEqual(["tryouts"]);
  });

  it("still answers without the database, without the events or tournaments", async () => {
    const missing = () => {
      throw new Error("SUPABASE_URL is not configured");
    };
    const site = await getIndexableSite(
      { ...sources({}), pickem: missing, tournaments: missing },
      ROUTES,
    );
    expect(site.predictionEvents).toEqual([]);
    expect(site.tournaments).toEqual([]);
    expect(site.routes).toEqual(["/", "/news"]);
  });
});
