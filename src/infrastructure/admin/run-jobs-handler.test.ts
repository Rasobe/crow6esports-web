import { describe, expect, it, vi } from "vitest";
import { createRunJobsHandler } from "./run-jobs-handler";

const ORIGIN = "https://crow6esports.com";

const post = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/admin/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: origin },
    body: new URLSearchParams(fields),
  });

const location = (response: Response) => response.headers.get("Location");

describe("run jobs handler", () => {
  it("lanza el turno pedido y vuelve a los avisos", async () => {
    const run = vi.fn().mockResolvedValue({});
    const handle = createRunJobsHandler({ run });

    expect(location(await handle(post({ schedule: "tick" }), "admin@crow6.com"))).toBe(
      "/admin/alerts?done=ran#tareas",
    );
    expect(run).toHaveBeenCalledWith("tick");
  });

  it("si falla alguna tarea lo dice", async () => {
    const handle = createRunJobsHandler({ run: vi.fn().mockRejectedValue(new Error("x")) });
    expect(location(await handle(post({ schedule: "morning" }), "admin@crow6.com"))).toBe(
      "/admin/alerts?error=job_failed#tareas",
    );
  });

  it("rechaza otro origen, sin sesión o un turno que no existe", async () => {
    const run = vi.fn();
    const handle = createRunJobsHandler({ run });

    expect((await handle(post({ schedule: "tick" }, "https://evil.test"), "a@b.c")).status).toBe(
      403,
    );
    expect((await handle(post({ schedule: "tick" }), undefined)).status).toBe(403);
    expect(location(await handle(post({ schedule: "hourly" }), "a@b.c"))).toBe(
      "/admin/alerts?error=invalid#tareas",
    );
    expect(run).not.toHaveBeenCalled();
  });
});
