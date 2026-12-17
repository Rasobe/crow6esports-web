import type { SupabaseClient } from "@supabase/supabase-js";
import type { ScheduledJobLog } from "@/domain/admin/scheduled-job-log.repository";
import type { JobStatus } from "@/domain/admin/scheduled-jobs";

interface JobStatusRow {
  job: string;
  last_run_at: string;
  last_ok_at: string | null;
  failing_since: string | null;
  last_error: string | null;
}

const toStatus = (row: JobStatusRow): JobStatus => ({
  job: row.job,
  lastRunAt: row.last_run_at,
  lastOkAt: row.last_ok_at,
  failingSince: row.failing_since,
  lastError: row.last_error,
});

const fail = (action: string, error: { message: string } | null) => {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
};

/** Necesita la clave de servicio: la tabla no tiene políticas. */
export function createSupabaseScheduledJobLog(client: SupabaseClient): ScheduledJobLog {
  const table = () => client.from("scheduled_job_status");
  return {
    async list() {
      const { data, error } = await table().select("*").order("job");
      fail("list the scheduled jobs", error);
      return ((data ?? []) as JobStatusRow[]).map(toStatus);
    },

    async find(job) {
      const { data, error } = await table().select("*").eq("job", job).maybeSingle();
      fail("read a scheduled job", error);
      return data ? toStatus(data as JobStatusRow) : null;
    },

    async save(status) {
      const { error } = await table().upsert({
        job: status.job,
        last_run_at: status.lastRunAt,
        last_ok_at: status.lastOkAt,
        failing_since: status.failingSince,
        last_error: status.lastError,
      });
      fail("save a scheduled job", error);
    },
  };
}
