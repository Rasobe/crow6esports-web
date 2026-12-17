import { isJobSchedule, type JobSchedule } from "@/domain/admin/scheduled-jobs";
import { isSameOriginStrict, jsonError, readFormFields, redirectTo } from "./admin-request";

const PAGE = "/admin/alerts";

interface RunJobsHandlerDeps {
  run: (schedule: JobSchedule) => Promise<unknown>;
}

/**
 * «Ejecutar ahora» del panel: lanza un turno de las tareas programadas sin esperar al cron. Solo
 * llega el superadmin: /api/admin/jobs no es de ningún rol del staff.
 */
export function createRunJobsHandler({ run }: RunJobsHandlerDeps) {
  return async (request: Request, adminEmail: string | undefined): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    if (!adminEmail) return jsonError("forbidden", 403);
    const { schedule } = (await readFormFields(request)) ?? {};
    if (!isJobSchedule(schedule)) return redirectTo(`${PAGE}?error=invalid#tareas`);
    try {
      await run(schedule);
      return redirectTo(`${PAGE}?done=ran#tareas`);
    } catch {
      // El detalle ya está en el estado de cada tarea y en el registro de Vercel
      return redirectTo(`${PAGE}?error=job_failed#tareas`);
    }
  };
}
