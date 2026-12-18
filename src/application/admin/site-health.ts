import { jobHealth, SCHEDULED_JOB_NAMES, type ScheduledJob } from "@/domain/admin/scheduled-jobs";
import type { ScheduledJobLog } from "@/domain/admin/scheduled-job-log.repository";

export interface SiteHealth {
  ok: boolean;
  database: "ok" | "down";
  /** Tareas que llevan más de dos turnos sin ejecutarse: el cron se ha parado. */
  late: ScheduledJob[];
  /** Tareas cuya última ejecución falló (el staff ya tiene el aviso en Discord). */
  failing: ScheduledJob[];
}

/**
 * Lo que consulta un monitor externo (Uptime Kuma): una sola lectura del registro de tareas, que
 * comprueba a la vez que la base de datos responde y que los crons siguen funcionando.
 */
export async function checkSiteHealth(
  getLog: () => ScheduledJobLog,
  now: Date,
): Promise<SiteHealth> {
  let statuses;
  try {
    statuses = await getLog().list();
  } catch {
    return { ok: false, database: "down", late: [], failing: [] };
  }
  const saved = new Map(statuses.map((status) => [status.job, status]));
  const health = SCHEDULED_JOB_NAMES.map((job) => ({
    job,
    health: jobHealth(job, saved.get(job) ?? null, now),
  }));
  const late = health.filter((item) => item.health === "late").map(({ job }) => job);
  const failing = health.filter((item) => item.health === "failing").map(({ job }) => job);
  return { ok: late.length + failing.length === 0, database: "ok", late, failing };
}
