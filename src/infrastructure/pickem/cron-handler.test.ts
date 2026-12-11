import { describe, expect, it, vi } from "vitest";
import { createCronHandler } from "./cron-handler";

const request = (authorization?: string) =>
  new Request("https://crow6esports.com/api/cron/pickem-tick", {
    headers: authorization ? { authorization } : {},
  });

describe("cron handler", () => {
  it("runs the job with the right secret", async () => {
    const job = vi.fn().mockResolvedValue({ event: "kickoff", done: [] });
    const response = await createCronHandler(
      () => "s3cret-value-1234",
      job,
    )(request("Bearer s3cret-value-1234"));
    expect(response.status).toBe(200);
    expect(job).toHaveBeenCalled();
  });

  it("refuses a wrong secret and stays closed without one", async () => {
    const job = vi.fn();
    expect((await createCronHandler(() => "s3cret", job)(request("Bearer nope"))).status).toBe(401);
    expect((await createCronHandler(() => undefined, job)(request("Bearer "))).status).toBe(401);
    expect(job).not.toHaveBeenCalled();
  });
});
