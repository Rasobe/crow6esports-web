import { describe, expect, it, vi } from "vitest";
import type { JoinNotifier, JoinRequestRepository } from "@/domain/tryouts/join-request";
import { createRateLimiter } from "@/infrastructure/http/rate-limiter";
import { createJoinHandler } from "./join-handler";

const ORIGIN = "https://crow6esports.com";
const CLIENT = "203.0.113.7";

const staff = {
  path: "staff",
  staffRole: "coach",
  discord: "zen.coach",
  birthDate: "2000-01-01",
  country: "España",
  experience: "Entreno a un equipo de 2v2 desde hace un año",
  motivation: "Quiero ayudar a que el club crezca",
  locale: "es",
  utmSource: "discord",
};

const request = (body: unknown) =>
  new Request(`${ORIGIN}/api/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN },
    body: JSON.stringify(body),
  });

function setup({ open = true, bot = false } = {}) {
  const save = vi.fn().mockResolvedValue(undefined);
  const notify = vi.fn().mockResolvedValue(undefined);
  const isOpen = vi.fn().mockResolvedValue(open);
  const handle = createJoinHandler({
    limiter: createRateLimiter({ limit: 5, windowMs: 60_000 }),
    isBot: async () => bot,
    isOpen,
    getRepository: () => ({ save }) as unknown as JoinRequestRepository,
    getNotifier: (): JoinNotifier => ({ notify }),
  });
  return { handle, save, notify, isOpen };
}

describe("join handler", () => {
  it("stores a valid request for an open path and notifies the club", async () => {
    const { handle, save, notify, isOpen } = setup();
    const response = await handle(request(staff), CLIENT);
    expect(response.status).toBe(200);
    expect(isOpen).toHaveBeenCalledWith("staff");
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ path: "staff", staffRole: "coach", discord: "zen.coach" }),
      "es",
      expect.objectContaining({ utmSource: "discord" }),
    );
    expect(notify).toHaveBeenCalled();
  });

  it("refuses a bot without storing anything", async () => {
    const { handle, save } = setup({ bot: true });
    expect((await handle(request(staff), CLIENT)).status).toBe(403);
    expect(save).not.toHaveBeenCalled();
  });

  it("refuses a closed path", async () => {
    const { handle, save } = setup({ open: false });
    const response = await handle(request(staff), CLIENT);
    expect(response.status).toBe(409);
    expect(save).not.toHaveBeenCalled();
  });

  it("asks creators for at least one platform and their links", async () => {
    const { handle, save } = setup();
    const creator = { ...staff, path: "creator", staffRole: undefined, platforms: [] };
    expect((await handle(request(creator), CLIENT)).status).toBe(400);
    expect(
      (await handle(request({ ...creator, platforms: ["twitch"], links: "" }), CLIENT)).status,
    ).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });

  it("refuses the player path, which goes through the tryout", async () => {
    const { handle } = setup();
    expect((await handle(request({ ...staff, path: "player" }), CLIENT)).status).toBe(400);
  });
});
