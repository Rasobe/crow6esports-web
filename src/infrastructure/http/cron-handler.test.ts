import { describe, expect, it, vi } from "vitest";
import { createCronHandler, runJobs } from "./cron-handler";

const request = (authorization?: string) =>
  new Request("https://crow6esports.com/api/cron/tick", {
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

describe("runJobs", () => {
  it("devuelve lo que ha hecho cada trabajo", async () => {
    expect(await runJobs({ a: async () => 1, b: async () => 2 })).toEqual({ a: 1, b: 2 });
  });

  it("si uno falla, los demás terminan y la tarea queda como fallida", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const other = vi.fn().mockResolvedValue("hecho");
    const broken = async () => {
      throw new Error("caído");
    };
    await expect(runJobs({ broken, other })).rejects.toThrow("broken");
    expect(other).toHaveBeenCalledOnce();
  });
});
