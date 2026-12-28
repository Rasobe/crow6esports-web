import type { AstroCookies } from "astro";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSupabasePlayerSession, PLAYER_COOKIE } from "./supabase-player-auth";

const CALLBACK = "https://crow6esports.com/api/pickem/auth/callback?next=%2Fes%2Faccount";

const playerAuth = (cookie = "") =>
  createSupabasePlayerSession({
    url: "https://project.supabase.co",
    anonKey: "anon",
    request: new Request("https://crow6esports.com/", { headers: { cookie } }),
    cookies: { set: vi.fn() } as unknown as AstroCookies,
    secure: true,
  }).auth;

const paramsOf = (url: string | null) => new URL(url ?? "").searchParams;

afterEach(() => vi.unstubAllGlobals());

describe("signInUrl", () => {
  it("asks Discord to skip the screen for players who already accepted", async () => {
    const params = paramsOf(await playerAuth().signInUrl("discord", CALLBACK));

    expect(params.get("provider")).toBe("discord");
    expect(params.get("prompt")).toBe("none");
    expect(params.get("redirect_to")).toBe(CALLBACK);
  });

  it("leaves Google with its own default", async () => {
    const params = paramsOf(await playerAuth().signInUrl("google", CALLBACK));

    expect(params.has("prompt")).toBe(false);
  });
});

describe("signOut", () => {
  it("only closes the session of this browser", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const session = {
      access_token: "access",
      refresh_token: "refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: "user" },
    };
    const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;

    await playerAuth(`${PLAYER_COOKIE}=${value}`).signOut();

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/logout?scope=local");
  });
});
