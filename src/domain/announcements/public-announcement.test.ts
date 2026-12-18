import { describe, expect, it } from "vitest";
import type { Article } from "@/domain/news/article";
import type { Tournament } from "@/domain/tournaments/tournament";
import { announcementKey, articlesToAnnounce, tournamentsToAnnounce } from "./public-announcement";

const now = new Date("2027-01-16T12:00:00.000Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();

const tournament = (patch: Partial<Tournament>) =>
  ({ id: "t1", slug: "copa", name: "Copa", isPrivate: false, ...patch }) as Tournament;

const article = (patch: Partial<Article>): Article => ({
  slug: "noticia",
  title: "Noticia",
  locale: "es",
  excerpt: "Resumen",
  date: new Date(hoursAgo(5)),
  cover: "/c.jpg",
  coverAlt: "",
  readingTime: 1,
  ...patch,
});

describe("tournamentsToAnnounce", () => {
  it("takes the public tournaments open for registration and the ones just finished", () => {
    const open = tournament({ id: "open", status: "registration" });
    const justFinished = tournament({ id: "fin", status: "finished", finishedAt: hoursAgo(3) });
    const result = tournamentsToAnnounce(
      [
        open,
        justFinished,
        tournament({ id: "private", status: "registration", isPrivate: true }),
        tournament({ id: "old", status: "finished", finishedAt: hoursAgo(72) }),
        tournament({ id: "live", status: "live" }),
      ],
      now,
    );
    expect(result).toEqual({ open: [open], finished: [justFinished] });
  });
});

describe("articlesToAnnounce", () => {
  it("takes the recent Spanish articles, and the English ones without a Spanish version", () => {
    const spanish = article({ slug: "copa", translationSlug: "cup" });
    const english = article({ slug: "cup", locale: "en" });
    const onlyEnglish = article({ slug: "solo", locale: "en" });
    const old = article({ slug: "vieja", date: new Date(hoursAgo(72)) });
    const future = article({ slug: "futura", date: new Date(hoursAgo(-24)) });
    expect(articlesToAnnounce([spanish, english, onlyEnglish, old, future], now)).toEqual([
      spanish,
      onlyEnglish,
    ]);
  });
});

describe("announcementKey", () => {
  it("is one per tournament and phase, and one per article", () => {
    const t = { id: "t1", slug: "copa", name: "Copa" };
    expect(announcementKey({ kind: "podium", tournament: t, podium: ["A"] })).toBe(
      "tournament:t1:podium",
    );
    expect(
      announcementKey({
        kind: "registration_open",
        tournament: { ...t, mode: "3v3", format: "swiss", startsAt: now.toISOString() },
      }),
    ).toBe("tournament:t1:registration");
    expect(announcementKey({ kind: "article", article: article({}) })).toBe("article:noticia");
  });
});
