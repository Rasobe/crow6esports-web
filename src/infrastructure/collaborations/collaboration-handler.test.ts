import { afterEach, describe, expect, it, vi } from "vitest";
import { createRateLimiter } from "@/infrastructure/http/rate-limiter";
import { createCollaborationHandler } from "./collaboration-handler";

const ORIGIN = "https://crow6esports.com";
const CLIENT = "203.0.113.7";

const proposal = {
  kind: "brand",
  organization: "Mandos Pérez",
  contactName: "Ana",
  email: "ana@example.com",
  link: "",
  message: "Queremos sortear un mando con vosotros",
};

const request = (body: unknown) =>
  new Request(`${ORIGIN}/api/collaborate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN },
    body: JSON.stringify(body),
  });

function setup({ bot = false, notify = vi.fn().mockResolvedValue(undefined) } = {}) {
  const handle = createCollaborationHandler({
    limiter: createRateLimiter({ limit: 2, windowMs: 60_000 }),
    isBot: async () => bot,
    getNotifier: () => ({ notify }),
  });
  return { handle, notify };
}

afterEach(() => vi.restoreAllMocks());

describe("collaboration handler", () => {
  it("sends a valid proposal to the club", async () => {
    const { handle, notify } = setup();
    expect((await handle(request(proposal), CLIENT)).status).toBe(200);
    expect(notify).toHaveBeenCalledWith({ ...proposal, link: undefined });
  });

  it.each([
    ["an unknown kind", { kind: "player" }],
    ["an invalid email", { email: "ana@" }],
    ["an email with a line break", { email: "ana@example.com\nBcc: x@example.com" }],
    ["a short message", { message: "Hola" }],
    ["no organization", { organization: " " }],
  ])("refuses %s", async (_case, change) => {
    const { handle, notify } = setup();
    expect((await handle(request({ ...proposal, ...change }), CLIENT)).status).toBe(400);
    expect(notify).not.toHaveBeenCalled();
  });

  it("answers a filled honeypot as if it had worked, without sending", async () => {
    const { handle, notify } = setup();
    expect((await handle(request({ ...proposal, website: "x" }), CLIENT)).status).toBe(200);
    expect(notify).not.toHaveBeenCalled();
  });

  it("refuses a bot and too many proposals in a row", async () => {
    const bot = setup({ bot: true });
    expect((await bot.handle(request(proposal), CLIENT)).status).toBe(403);
    expect(bot.notify).not.toHaveBeenCalled();

    const { handle } = setup();
    await handle(request(proposal), CLIENT);
    await handle(request(proposal), CLIENT);
    expect((await handle(request(proposal), CLIENT)).status).toBe(429);
  });

  it("says it failed when the email does not go out", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { handle } = setup({ notify: vi.fn().mockRejectedValue(new Error("down")) });
    expect((await handle(request(proposal), CLIENT)).status).toBe(502);
  });
});
