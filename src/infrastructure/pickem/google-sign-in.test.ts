import { createHash } from "node:crypto";
import type { AstroCookies } from "astro";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGoogleSignIn, GOOGLE_COOKIE } from "./google-sign-in";

const REDIRECT = "https://crow6esports.com/api/pickem/auth/google-callback";

function setup() {
  const jar = new Map<string, unknown>();
  const cookies = {
    set: vi.fn((name: string, value: unknown) => jar.set(name, value)),
    get: (name: string) => (jar.has(name) ? { json: () => jar.get(name) } : undefined),
    delete: (name: string) => jar.delete(name),
  };
  const openSession = vi.fn().mockResolvedValue(true);
  const fetchMock = vi
    .fn()
    .mockImplementation(async () => Response.json({ id_token: "id", access_token: "access" }));
  vi.stubGlobal("fetch", fetchMock);
  const google = createGoogleSignIn({
    clientId: "client",
    clientSecret: "secret",
    cookies: cookies as unknown as AstroCookies,
    secure: true,
    openSession,
  });
  const params = new URL(google.start(REDIRECT, "/es/account")).searchParams;
  return { jar, cookies, openSession, fetchMock, google, params };
}

const sha256 = (value: string, encoding: "hex" | "base64url") =>
  createHash("sha256").update(value).digest(encoding);

afterEach(() => vi.unstubAllGlobals());

describe("createGoogleSignIn", () => {
  it("sends the player to Google with our own address to come back to", () => {
    const { params, cookies } = setup();

    expect(params.get("redirect_uri")).toBe(REDIRECT);
    expect(params.get("scope")).toBe("openid email profile");
    expect(cookies.set).toHaveBeenCalledWith(
      GOOGLE_COOKIE,
      expect.anything(),
      expect.objectContaining({ httpOnly: true, secure: true, sameSite: "lax" }),
    );
  });

  it("opens the session with the tokens and forgets the attempt", async () => {
    const { google, params, openSession, fetchMock, jar } = setup();

    const result = await google.complete(REDIRECT, { code: "code", state: params.get("state") });

    expect(result).toEqual({ ok: true, next: "/es/account" });
    const body = fetchMock.mock.calls[0]?.[1]?.body as URLSearchParams;
    expect(body.get("redirect_uri")).toBe(REDIRECT);
    expect(sha256(body.get("code_verifier")!, "base64url")).toBe(params.get("code_challenge"));
    const tokens = openSession.mock.calls[0]?.[0];
    expect(tokens).toMatchObject({ idToken: "id", accessToken: "access" });
    expect(sha256(tokens.nonce, "hex")).toBe(params.get("nonce"));
    expect(jar.size).toBe(0);
  });

  it("refuses an answer that this browser did not ask for", async () => {
    const forged = setup();
    expect(await forged.google.complete(REDIRECT, { code: "code", state: "other" })).toEqual({
      ok: false,
      next: "/es/account",
    });
    expect(forged.fetchMock).not.toHaveBeenCalled();

    const lost = setup();
    lost.jar.clear();
    expect(
      await lost.google.complete(REDIRECT, { code: "code", state: lost.params.get("state") }),
    ).toEqual({ ok: false, next: null });
    expect(lost.openSession).not.toHaveBeenCalled();
  });

  it("does not sign in when the player cancels or Google fails", async () => {
    const cancelled = setup();
    const state = cancelled.params.get("state");
    expect((await cancelled.google.complete(REDIRECT, { code: null, state })).ok).toBe(false);

    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = setup();
    broken.fetchMock.mockResolvedValue(new Response("{}", { status: 400 }));
    const answer = { code: "code", state: broken.params.get("state") };
    expect((await broken.google.complete(REDIRECT, answer)).ok).toBe(false);
    expect(broken.openSession).not.toHaveBeenCalled();
  });
});
