import { afterEach, describe, expect, it, vi } from "vitest";
import type { ScheduledJobLog } from "@/domain/admin/scheduled-job-log.repository";
import type { JobStatus } from "@/domain/admin/scheduled-jobs";
import { runScheduledJobs, type JobAlert } from "./scheduled-jobs";

const NOW = new Date("2027-01-10T18:00:00.000Z");

function memoryLog(initial: JobStatus[] = []): ScheduledJobLog & { saved: JobStatus[] } {
  const rows = new Map(initial.map((status) => [status.job, status]));
  const saved: JobStatus[] = [];
  return {
    saved,
    list: async () => [...rows.values()],
    find: async (job) => rows.get(job) ?? null,
    save: async (status) => {
      rows.set(status.job, status);
      saved.push(status);
    },
  };
}

const broken = async () => {
  throw new Error("caído");
};

afterEach(() => vi.restoreAllMocks());

describe("runScheduledJobs", () => {
  it("devuelve lo que ha hecho cada tarea y guarda que fue bien", async () => {
    const log = memoryLog();
    const result = await runScheduledJobs(
      { tournaments: async () => 1, pickem: async () => 2 },
      { log, notify: null, now: () => NOW },
    );
    expect(result).toEqual({ tournaments: 1, pickem: 2 });
    expect(log.saved.map(({ job, failingSince }) => ({ job, failingSince }))).toEqual([
      { job: "tournaments", failingSince: null },
      { job: "pickem", failingSince: null },
    ]);
  });

  it("si una falla, las demás terminan, se avisa una vez y la ejecución queda como fallida", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const log = memoryLog();
    const alerts: JobAlert[] = [];
    const other = vi.fn().mockResolvedValue("hecho");
    const deps = {
      log,
      notify: async (alert: JobAlert) => void alerts.push(alert),
      now: () => NOW,
    };

    await expect(runScheduledJobs({ retention: broken, pickem: other }, deps)).rejects.toThrow(
      "retention",
    );
    expect(other).toHaveBeenCalledOnce();
    expect(alerts).toEqual([{ job: "retention", transition: "failed", error: "caído" }]);

    // Sigue fallando: no se repite el aviso
    await expect(runScheduledJobs({ retention: broken }, deps)).rejects.toThrow();
    expect(alerts).toHaveLength(1);

    await runScheduledJobs({ retention: async () => "ok" }, deps);
    expect(alerts.at(-1)).toEqual({ job: "retention", transition: "recovered", error: null });
  });

  it("si el registro o el aviso fallan, la tarea no cambia de resultado", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const log = { ...memoryLog(), save: vi.fn().mockRejectedValue(new Error("sin base")) };
    expect(
      await runScheduledJobs({ pickem: async () => 1 }, { log, notify: null, now: () => NOW }),
    ).toEqual({ pickem: 1 });

    const notify = vi.fn().mockRejectedValue(new Error("sin Discord"));
    await expect(
      runScheduledJobs({ pickem: broken }, { log: memoryLog(), notify, now: () => NOW }),
    ).rejects.toThrow("pickem");
    expect(notify).toHaveBeenCalledOnce();
  });

  it("sin registro solo ejecuta", async () => {
    expect(
      await runScheduledJobs(
        { pickem: async () => 1 },
        { log: null, notify: null, now: () => NOW },
      ),
    ).toEqual({ pickem: 1 });
  });
});
