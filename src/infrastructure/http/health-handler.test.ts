import { describe, expect, it } from "vitest";
import { SCHEDULED_JOB_NAMES, type JobStatus } from "@/domain/admin/scheduled-jobs";
import type { ScheduledJobLog } from "@/domain/admin/scheduled-job-log.repository";
import { createHealthHandler } from "./health-handler";

const now = new Date("2027-01-16T12:00:00.000Z");
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

const status = (job: string, patch: Partial<JobStatus> = {}): JobStatus => ({
  job,
  lastRunAt: minutesAgo(1),
  lastOkAt: minutesAgo(1),
  failingSince: null,
  lastError: null,
  ...patch,
});

const logOf = (statuses: JobStatus[]) => () =>
  ({ list: async () => statuses }) as unknown as ScheduledJobLog;
const healthy = () => SCHEDULED_JOB_NAMES.map((job) => status(job));

describe("health handler", () => {
  it("answers 200 while the database answers and every job runs on time", async () => {
    const response = await createHealthHandler(logOf(healthy()), () => now)();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok", database: "ok", late: [], failing: [] });
  });

  it("answers 503 naming the jobs that stopped or fail", async () => {
    const statuses = healthy().map((item) =>
      item.job === "tournaments"
        ? { ...item, lastRunAt: minutesAgo(60) }
        : item.job === "pickem"
          ? { ...item, failingSince: minutesAgo(15), lastError: "boom" }
          : item,
    );
    const response = await createHealthHandler(logOf(statuses), () => now)();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      status: "degraded",
      database: "ok",
      late: ["tournaments"],
      failing: ["pickem"],
    });
  });

  it("answers 503 without the database, and never leaks the error", async () => {
    const response = await createHealthHandler(
      () =>
        ({
          list: async () => {
            throw new Error("password authentication failed for user postgres");
          },
        }) as unknown as ScheduledJobLog,
      () => now,
    )();
    expect(response.status).toBe(503);
    const body = await response.text();
    expect(body).not.toContain("password");
    expect(JSON.parse(body)).toMatchObject({ status: "degraded", database: "down" });
  });

  it("does not count a job that has never run yet", async () => {
    const response = await createHealthHandler(logOf([]), () => now)();
    expect(response.status).toBe(200);
  });
});
