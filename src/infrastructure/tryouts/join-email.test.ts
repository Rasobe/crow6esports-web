import { describe, expect, it } from "vitest";
import { buildJoinEmail } from "./join-email";

describe("buildJoinEmail", () => {
  it("escapa lo que escribe quien manda la solicitud", () => {
    const { html, subject } = buildJoinEmail({
      path: "creator",
      platforms: ["twitch", "tiktok"],
      links: "https://twitch.tv/<script>",
      discord: "zen",
      birthDate: "2000-01-01",
      country: "España",
      experience: "Hago directos <b>cada día</b>",
      motivation: "Quiero crecer con el club",
    });
    expect(subject).toBe("Creador de contenido: zen");
    expect(html).toContain("Twitch, TikTok");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;b&gt;cada día&lt;/b&gt;");
    expect(html).not.toContain("<script>");
  });

  it("enseña el juego y si trae equipo", () => {
    const { html } = buildJoinEmail({
      path: "game",
      game: "Valorant",
      gameRoster: "team",
      discord: "zen",
      birthDate: "2000-01-01",
      country: "España",
      experience: "Jugamos ligas amateur",
      motivation: "Queremos una casa",
    });
    expect(html).toContain("Valorant");
    expect(html).toContain("Trae un equipo");
  });
});
