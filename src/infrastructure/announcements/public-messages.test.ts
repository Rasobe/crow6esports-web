import { describe, expect, it } from "vitest";
import { publicAnnouncementMessage } from "./public-messages";

const SITE = "https://crow6esports.com";

describe("publicAnnouncementMessage", () => {
  it("opens registration with the format, the Spanish date and the link", () => {
    const text = publicAnnouncementMessage(
      {
        kind: "registration_open",
        tournament: {
          id: "t1",
          slug: "copa-huesca",
          name: "Copa Huesca",
          mode: "3v3",
          format: "double_elim",
          startsAt: "2027-01-16T17:00:00.000Z",
          secondDayStartsAt: "2027-01-17T16:00:00.000Z",
          registrationClosesAt: "2027-01-14T17:00:00.000Z",
        },
      },
      SITE,
    );
    expect(text).toBe(
      [
        "🏆 **Inscripciones abiertas: Copa Huesca**",
        "3v3 · Doble eliminación · sábado, 16 de enero, 18:00 CET",
        "Fase final: domingo, 17 de enero, 17:00 CET",
        "Inscripción hasta: jueves, 14 de enero, 18:00 CET",
        "Apúntate aquí: https://crow6esports.com/es/tournaments/copa-huesca",
      ].join("\n"),
    );
  });

  it("lists the podium with medals and escapes the team names", () => {
    const text = publicAnnouncementMessage(
      {
        kind: "podium",
        tournament: { id: "t1", slug: "copa", name: "Copa" },
        podium: ["Halcones", "**Nebula**", "Turbo"],
      },
      SITE,
    );
    expect(text).toContain("🥇 Halcones\n🥈 \\*\\*Nebula\\*\\*\n🥉 Turbo");
    expect(text).toContain("https://crow6esports.com/es/tournaments/copa");
  });

  it("links the article in its own language", () => {
    const text = publicAnnouncementMessage(
      {
        kind: "article",
        article: { slug: "cup", title: "Cup results", excerpt: "The podium.", locale: "en" },
      },
      SITE,
    );
    expect(text).toBe("📰 **Cup results**\nThe podium.\nhttps://crow6esports.com/en/news/cup");
  });

  it("sends people to the stream when a series goes on air", () => {
    const text = publicAnnouncementMessage(
      {
        kind: "on_air",
        tournament: { id: "t1", slug: "copa", name: "Copa" },
        matchId: "m1",
        number: 3,
        teams: ["Halcones", "_Nebula_"],
        streamUrl: "https://twitch.tv/crow6",
      },
      SITE,
    );
    expect(text).toBe(
      [
        "🔴 **En directo: Halcones contra \\_Nebula\\_**",
        "Serie 3 de Copa",
        "Míralo aquí: https://twitch.tv/crow6",
      ].join("\n"),
    );
  });
});
