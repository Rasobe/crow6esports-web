import { describe, expect, it } from "vitest";
import { cdnCacheControl, isShareable, pageCachePolicy } from "./page-cache";

describe("pageCachePolicy", () => {
  it.each([
    "/es/matches",
    "/es/collaborate",
    "/en/news",
    "/es/news/crow-6-vuelve",
    "/es/predictions/bases",
    "/es/terms",
  ])("keeps content pages for an hour: %s", (path) => {
    expect(pageCachePolicy(path)).toEqual({ maxAge: 3600, staleWhileRevalidate: 86400 });
  });

  it.each([
    "/es",
    "/en/",
    "/es/team",
    "/es/join",
    "/en/join/player",
    "/es/join/staff",
    "/es/tournaments",
    "/es/tournaments/hall-of-fame",
    "/es/crow-cup",
    "/es/community",
    "/en/predictions",
    "/es/predictions/rlcs-2027",
  ])("keeps pages with live data for a minute: %s", (path) => {
    expect(pageCachePolicy(path)).toEqual({ maxAge: 60, staleWhileRevalidate: 300 });
  });

  it.each([
    "/",
    "/team",
    "/es/account",
    "/es/sign-in",
    "/es/community/abc123",
    "/es/tournaments/copa-abc",
    "/es/tournaments/copa/m/1",
    "/es/predictions/play",
    "/es/predictions/ranking",
    "/es/predictions/free",
    "/es/news/a/b",
    "/admin",
    "/api/players/session",
    "/fr/team",
  ])("never caches personal, private or unknown paths: %s", (path) => {
    expect(pageCachePolicy(path)).toBeNull();
  });
});

describe("cdnCacheControl", () => {
  it("lets the CDN serve a stale copy while it renders a new one", () => {
    expect(cdnCacheControl({ maxAge: 60, staleWhileRevalidate: 300 })).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
  });
});

describe("isShareable", () => {
  it("only shares successful responses that set no cookies", () => {
    expect(isShareable(200, false)).toBe(true);
    expect(isShareable(404, false)).toBe(false);
    expect(isShareable(200, true)).toBe(false);
  });
});
