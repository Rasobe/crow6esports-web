/** El tick de vercel.json: el plan Hobby no permite ir más a menudo. */
export const TICK_MINUTES = 15;
const DAY_MINUTES = 24 * 60;

/**
 * Las tareas programadas y cada cuánto se lanzan. Los torneos van cada minuto desde pg_cron de
 * Supabase, para cerrar plazos a su hora; el tick de vercel.json los relanza si pg_cron se para.
 * Las seis siguientes van en el tick, y la última, en el aviso diario de las predicciones.
 */
export const SCHEDULED_JOBS = {
  tournaments: { schedule: "minute", everyMinutes: 1, fallback: "tick" },
  pickem: { schedule: "tick", everyMinutes: TICK_MINUTES },
  rankReviews: { schedule: "tick", everyMinutes: TICK_MINUTES },
  retention: { schedule: "tick", everyMinutes: TICK_MINUTES },
  announcements: { schedule: "tick", everyMinutes: TICK_MINUTES },
  indexing: { schedule: "tick", everyMinutes: TICK_MINUTES },
  badges: { schedule: "tick", everyMinutes: TICK_MINUTES },
  pickemMorning: { schedule: "morning", everyMinutes: DAY_MINUTES },
} as const;

export type ScheduledJob = keyof typeof SCHEDULED_JOBS;
export type JobSchedule = (typeof SCHEDULED_JOBS)[ScheduledJob]["schedule"];

export const SCHEDULED_JOB_NAMES = Object.keys(SCHEDULED_JOBS) as ScheduledJob[];
export const JOB_SCHEDULES: readonly JobSchedule[] = ["minute", "tick", "morning"];

export const isJobSchedule = (value: unknown): value is JobSchedule =>
  (JOB_SCHEDULES as readonly unknown[]).includes(value);

/** Lo que se guarda de cada tarea. */
export interface JobStatus {
  job: string;
  /** ISO 8601. */
  lastRunAt: string;
  lastOkAt: string | null;
  /** La primera ejecución fallida seguida; null mientras funciona. */
  failingSince: string | null;
  lastError: string | null;
}

export interface JobRun {
  ok: boolean;
  /** ISO 8601. */
  at: string;
  error: string | null;
}

/** El error que se guarda y se manda al staff: corto, para Discord y para la tabla. */
export const JOB_ERROR_MAX = 300;

export const describeJobError = (error: unknown): string => {
  const text = error instanceof Error ? error.message : String(error);
  return text.length > JOB_ERROR_MAX ? `${text.slice(0, JOB_ERROR_MAX - 1)}…` : text;
};

/** Cómo queda una tarea tras una ejecución. */
export const nextJobStatus = (job: string, previous: JobStatus | null, run: JobRun): JobStatus =>
  run.ok
    ? { job, lastRunAt: run.at, lastOkAt: run.at, failingSince: null, lastError: null }
    : {
        job,
        lastRunAt: run.at,
        lastOkAt: previous?.lastOkAt ?? null,
        failingSince: previous?.failingSince ?? run.at,
        lastError: run.error,
      };

/** Solo se avisa al empezar a fallar y al recuperarse: no cada 15 minutos. */
export type JobTransition = "failed" | "recovered" | null;

export function jobTransition(previous: JobStatus | null, run: Pick<JobRun, "ok">): JobTransition {
  const wasFailing = Boolean(previous?.failingSince);
  if (!run.ok && !wasFailing) return "failed";
  if (run.ok && wasFailing) return "recovered";
  return null;
}

/**
 * - never: aún no hay ninguna ejecución guardada.
 * - failing: la última falló.
 * - late: lleva más de dos turnos sin ejecutarse; el cron se ha parado o no llega.
 */
export type JobHealth = "ok" | "failing" | "late" | "never";

/** Margen por si Vercel lanza la tarea con algo de retraso. */
const LATE_MARGIN_MINUTES = 5;

export function jobHealth(job: ScheduledJob, status: JobStatus | null, now: Date): JobHealth {
  if (!status) return "never";
  if (status.failingSince) return "failing";
  const lateAfter = (2 * SCHEDULED_JOBS[job].everyMinutes + LATE_MARGIN_MINUTES) * 60_000;
  return now.getTime() - new Date(status.lastRunAt).getTime() > lateAfter ? "late" : "ok";
}

/**
 * Una tarea con respaldo también corre en ese otro turno mientras la suya no llega: nunca se ha
 * ejecutado (pg_cron sin configurar) o lleva tiempo sin hacerlo. Si llega pero falla, no: el
 * problema no es el turno.
 */
export function needsFallback(job: ScheduledJob, status: JobStatus | null, now: Date): boolean {
  const health = jobHealth(job, status, now);
  return health === "never" || health === "late";
}

export const fallbackOf = (job: ScheduledJob): JobSchedule | null => {
  const definition = SCHEDULED_JOBS[job];
  return "fallback" in definition ? definition.fallback : null;
};

/** Las que necesitan a alguien: fallan o se han dejado de ejecutar. */
export const needsAttention = (health: JobHealth) => health === "failing" || health === "late";
