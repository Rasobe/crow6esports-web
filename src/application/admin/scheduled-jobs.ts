import type { ScheduledJobLog } from "@/domain/admin/scheduled-job-log.repository";
import {
  describeJobError,
  jobTransition,
  nextJobStatus,
  type JobStatus,
  type JobTransition,
  type ScheduledJob,
} from "@/domain/admin/scheduled-jobs";

export interface JobAlert {
  job: ScheduledJob;
  transition: Exclude<JobTransition, null>;
  error: string | null;
}

export interface ScheduledJobsDeps {
  /** Null sin base de datos: las tareas se ejecutan igual, sin registro. */
  log: ScheduledJobLog | null;
  /** Null sin canal del staff. */
  notify: ((alert: JobAlert) => Promise<void>) | null;
  now: () => Date;
}

/**
 * Lanza varias tareas a la vez: si una falla, las demás terminan igual. Guarda cómo ha ido cada
 * una y avisa al staff cuando una empieza a fallar o se recupera. Si alguna ha fallado, termina
 * con error para que también quede en el registro de Vercel.
 */
export async function runScheduledJobs(
  jobs: Partial<Record<ScheduledJob, () => Promise<unknown>>>,
  deps: ScheduledJobsDeps,
): Promise<Record<string, unknown>> {
  const names = Object.keys(jobs) as ScheduledJob[];
  const results = await Promise.allSettled(names.map((name) => jobs[name]!()));
  await Promise.all(
    names.map((name, index) => {
      const result = results[index]!;
      if (result.status === "rejected") console.error(`The ${name} job failed`, result.reason);
      return track(name, result, deps);
    }),
  );
  const failed = names.filter((_, index) => results[index]!.status === "rejected");
  if (failed.length > 0) throw new Error(`Failed jobs: ${failed.join(", ")}`);
  return Object.fromEntries(
    names.map((name, index) => {
      const result = results[index]!;
      return [name, result.status === "fulfilled" ? result.value : null];
    }),
  );
}

/** El registro y el aviso son un extra: si fallan, la tarea no cambia de resultado. */
async function track(
  job: ScheduledJob,
  result: PromiseSettledResult<unknown>,
  { log, notify, now }: ScheduledJobsDeps,
): Promise<void> {
  if (!log) return;
  const run = {
    ok: result.status === "fulfilled",
    at: now().toISOString(),
    error: result.status === "rejected" ? describeJobError(result.reason) : null,
  };
  let previous: JobStatus | null;
  try {
    previous = await log.find(job);
    await log.save(nextJobStatus(job, previous, run));
  } catch (error) {
    console.error(`The status of the ${job} job could not be saved`, error);
    return;
  }
  const transition = jobTransition(previous, run);
  if (!transition || !notify) return;
  try {
    await notify({ job, transition, error: run.error });
  } catch (error) {
    console.error(`The staff could not be told about the ${job} job`, error);
  }
}
