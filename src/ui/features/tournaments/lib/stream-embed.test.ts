import { describe, expect, it } from "vitest";
import { streamEmbedUrl } from "./stream-embed";

const HOST = "crow6esports.com";

describe("streamEmbedUrl", () => {
  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ?t=3",
    "https://www.youtube.com/live/dQw4w9WgXcQ",
  ])("incrusta %s sin cookies", (url) => {
    expect(streamEmbedUrl(url, HOST)).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1",
    );
  });

  it("incrusta un canal o un vídeo de Twitch con el dominio de la web", () => {
    expect(streamEmbedUrl("https://www.twitch.tv/crow6esports", HOST)).toBe(
      "https://player.twitch.tv/?channel=crow6esports&parent=crow6esports.com&autoplay=true",
    );
    expect(streamEmbedUrl("https://twitch.tv/videos/123456", HOST)).toContain("video=123456");
  });

  it.each([
    "https://kick.com/crow6",
    "https://youtube.com/@crow6",
    "https://twitch.tv/",
    "https://twitch.tv.evil.example/crow6",
    "no es un enlace",
  ])("solo enlaza %s", (url) => {
    expect(streamEmbedUrl(url, HOST)).toBeNull();
  });
});
