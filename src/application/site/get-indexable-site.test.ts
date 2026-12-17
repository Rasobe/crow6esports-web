import { describe, expect, it } from "vitest";
import type { ArticleRepository } from "@/domain/news/article.repository";
import type { ClubMatchRepository } from "@/domain/matches/club-match.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { getIndexableSite } from "./get-indexable-site";

const ROUTES = {
  live: ["/", "/matches", "/community", "/tournaments", "/news"],
  matches: "/matches",
  players: "/community",
  tournaments: "/tournaments",
  pickem: "/predictions",
};

const sources = (pickem: Partial<PickemRepository>) => ({
  articles: { findAll: async () => [] } as unknown as ArticleRepository,
  matches: { findAll: async () => [] } as unknown as ClubMatchRepository,
  pickem: () => pickem as PickemRepository,
});

describe("getIndexableSite", () => {
  it("leaves out the pages in noindex: no matches, players and tournaments", async () => {
    const site = await getIndexableSite(sources({ listEvents: async () => [] }), ROUTES);
    expect(site.routes).toEqual(["/", "/news"]);
  });

  it("still answers without the database, without the prediction events", async () => {
    const site = await getIndexableSite(
      {
        ...sources({}),
        pickem: () => {
          throw new Error("SUPABASE_URL is not configured");
        },
      },
      ROUTES,
    );
    expect(site.predictionEvents).toEqual([]);
  });
});
