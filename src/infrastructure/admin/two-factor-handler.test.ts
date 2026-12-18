import { describe, expect, it, vi } from "vitest";
import { createRateLimiter } from "@/infrastructure/http/rate-limiter";
import { createTwoFactorHandler } from "./two-factor-handler";

const ORIGIN = "https://crow6esports.com";
const CLIENT = "203.0.113.7";

const codeRequest = (code: string, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}/api/admin/2fa`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGIN, ...headers },
    body: new URLSearchParams({ code }),
  });

function setup({ limit = 10, verify = vi.fn().mockResolvedValue(true) } = {}) {
  const handle = createTwoFactorHandler({
    limiter: createRateLimiter({ limit, windowMs: 60_000 }),
    verify,
  });
  return { handle, verify };
}

describe("two-factor handler", () => {
  it("enters the panel with a valid code, spaces allowed", async () => {
    const { handle, verify } = setup();

    const response = await handle(codeRequest("123 456"), CLIENT);

    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/admin");
    expect(verify).toHaveBeenCalledWith("123456");
  });

  it("answers JSON to the page script, so the setup QR stays the same", async () => {
    const { handle } = setup({ verify: vi.fn().mockResolvedValue(false) });
    const accept = { Accept: "application/json" };

    const wrong = await handle(codeRequest("000000", accept), CLIENT);
    expect(wrong.status).toBe(400);
    await expect(wrong.json()).resolves.toEqual({ error: "invalid_code" });

    const ok = await setup().handle(codeRequest("123456", accept), CLIENT);
    await expect(ok.json()).resolves.toEqual({ location: "/admin" });
  });

  it("rejects malformed codes without asking Supabase", async () => {
    const { handle, verify } = setup();

    for (const code of ["", "12345", "1234567", "abcdef"]) {
      const response = await handle(codeRequest(code), CLIENT);
      expect(response.headers.get("Location")).toBe("/admin/2fa?error=invalid_code");
    }
    expect(verify).not.toHaveBeenCalled();
  });

  it("ignores requests from another origin", async () => {
    const { handle, verify } = setup();

    await handle(codeRequest("123456", { Origin: "https://evil.example" }), CLIENT);

    expect(verify).not.toHaveBeenCalled();
  });

  it("stops guessing after too many attempts", async () => {
    const { handle, verify } = setup({ limit: 2, verify: vi.fn().mockResolvedValue(false) });

    await handle(codeRequest("000000"), CLIENT);
    await handle(codeRequest("000001"), CLIENT);
    const blocked = await handle(codeRequest("000002"), CLIENT);

    expect(blocked.headers.get("Location")).toBe("/admin/2fa?error=rate_limited");
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it("counts the attempts of each account apart", async () => {
    const { handle, verify } = setup({ limit: 1, verify: vi.fn().mockResolvedValue(false) });

    await handle(codeRequest("000000"), "ana@crow6esports.com");
    const other = await handle(codeRequest("000000"), "bea@crow6esports.com");

    expect(other.headers.get("Location")).toBe("/admin/2fa?error=invalid_code");
    expect(verify).toHaveBeenCalledTimes(2);
  });
});
