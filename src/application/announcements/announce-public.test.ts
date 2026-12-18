import { describe, expect, it } from "vitest";
import type { ArticleRepository } from "@/domain/news/article.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import { announcePublicNews } from "./announce-public";

const now = new Date("2027-01-16T12:00:00.000Z");

const open = {
  id: "t1",
  slug: "copa",
  name: "Copa",
  isPrivate: false,
  status: "registration",
} as Tournament;

const deps = (published: string[], claimed = new Set<string>()) => ({
  tournaments: {
    listPublic: async () => [open],
  } as unknown as TournamentDirectory,
  articles: {
    findAll: async () => [
      { slug: "nueva", title: "Nueva", locale: "es", excerpt: "", date: new Date(now) },
    ],
  } as unknown as ArticleRepository,
  log: {
    claim: async (key: string) => {
      if (claimed.has(key)) return false;
      claimed.add(key);
      return true;
    },
  },
  announcer: { publish: async (message: string) => void published.push(message) },
  message: (announcement: { kind: string }) => announcement.kind,
});

describe("announcePublicNews", () => {
  it("announces each new thing once, however often it runs", async () => {
    const published: string[] = [];
    const claimed = new Set<string>();
    const first = await announcePublicNews(deps(published, claimed), now);
    const second = await announcePublicNews(deps(published, claimed), now);

    expect(first.announced).toEqual(["tournament:t1:registration", "article:nueva"]);
    expect(second.announced).toEqual([]);
    expect(published).toEqual(["registration_open", "article"]);
  });

  it("does nothing without a webhook", async () => {
    const result = await announcePublicNews({ ...deps([]), announcer: null }, now);
    expect(result.announced).toEqual([]);
  });
});
