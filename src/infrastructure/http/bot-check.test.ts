import { afterEach, describe, expect, it, vi } from "vitest";
import { createBotCheck } from "./bot-check";

afterEach(() => vi.restoreAllMocks());

describe("bot check", () => {
  it("returns the verdict", async () => {
    expect(await createBotCheck(async () => ({ isBot: true }))()).toBe(true);
    expect(await createBotCheck(async () => ({ isBot: false }))()).toBe(false);
  });

  it("lets the request through when the service fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const check = createBotCheck(async () => {
      throw new Error("unavailable");
    });
    expect(await check()).toBe(false);
    expect(log).toHaveBeenCalled();
  });
});
