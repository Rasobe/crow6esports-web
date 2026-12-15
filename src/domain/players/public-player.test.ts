import { describe, expect, it } from "vitest";
import { discordAvatarSrc } from "./public-player";

const BASE = "https://cdn.discordapp.com/avatars/559498020358586369";

describe("discordAvatarSrc", () => {
  it("keeps static Discord avatars as they are", () => {
    expect(discordAvatarSrc(`${BASE}/8176ee9aa92e.png`)).toBe(`${BASE}/8176ee9aa92e.png`);
    expect(discordAvatarSrc("https://cdn.discordapp.com/embed/avatars/2.png")).toBe(
      "https://cdn.discordapp.com/embed/avatars/2.png",
    );
  });

  it("asks for the static version of animated avatars", () => {
    expect(discordAvatarSrc(`${BASE}/a_85f987b77900.gif`)).toBe(`${BASE}/a_85f987b77900.webp`);
    expect(discordAvatarSrc(`${BASE}/a_85f987b77900.png`)).toBe(`${BASE}/a_85f987b77900.webp`);
    expect(discordAvatarSrc(`${BASE}/a_85f987b77900.gif?size=128`)).toBe(
      `${BASE}/a_85f987b77900.webp?size=128`,
    );
  });

  it("drops anything outside the Discord CDN", () => {
    expect(discordAvatarSrc(null)).toBeNull();
    expect(discordAvatarSrc("https://example.com/avatars/a.png")).toBeNull();
  });
});
