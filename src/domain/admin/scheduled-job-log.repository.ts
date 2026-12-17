import type { JobStatus } from "./scheduled-jobs";

/** El estado de las tareas programadas. Solo lo usa el servidor. */
export interface ScheduledJobLog {
  list(): Promise<JobStatus[]>;
  /** Null si esa tarea nunca se había ejecutado. */
  find(job: string): Promise<JobStatus | null>;
  save(status: JobStatus): Promise<void>;
}
