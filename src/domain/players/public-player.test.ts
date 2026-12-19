import { describe, expect, it } from "vitest";
import { discordAvatarAt, discordAvatarSrc } from "./public-player";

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
    // Con parámetros Discord responde 404
    expect(discordAvatarSrc(`${BASE}/a_85f987b77900.gif?size=128`)).toBe(
      `${BASE}/a_85f987b77900.webp`,
    );
    expect(discordAvatarSrc(`${BASE}/a_85f987b77900.webp?size=1024`)).toBe(
      `${BASE}/a_85f987b77900.webp`,
    );
  });

  it("drops anything outside the Discord CDN", () => {
    expect(discordAvatarSrc(null)).toBeNull();
    expect(discordAvatarSrc("https://example.com/avatars/a.png")).toBeNull();
  });
});

describe("discordAvatarAt", () => {
  it("asks Discord for a small WebP of an uploaded avatar", () => {
    expect(discordAvatarAt(`${BASE}/8176ee9aa92e.png`, 128)).toBe(
      `${BASE}/8176ee9aa92e.webp?size=128`,
    );
  });

  it("keeps animated avatars without a size, which Discord answers with 404", () => {
    expect(discordAvatarAt(`${BASE}/a_85f987b77900.webp`, 256)).toBe(`${BASE}/a_85f987b77900.webp`);
  });

  it("keeps the default avatars, which only exist as PNG", () => {
    const fallback = "https://cdn.discordapp.com/embed/avatars/2.png";
    expect(discordAvatarAt(fallback, 128)).toBe(fallback);
  });
});
