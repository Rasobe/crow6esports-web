import { checkSiteHealth } from "@/application/admin/site-health";
import type { ScheduledJobLog } from "@/domain/admin/scheduled-job-log.repository";

/**
 * GET /api/health: 200 si todo va bien, 503 si la base de datos no responde o algún cron está
 * parado o fallando. Sin datos privados: solo el nombre de las tareas. Nunca se guarda en caché.
 */
export function createHealthHandler(getLog: () => ScheduledJobLog, now = () => new Date()) {
  return async (): Promise<Response> => {
    const { ok, ...health } = await checkSiteHealth(getLog, now());
    return Response.json(
      { status: ok ? "ok" : "degraded", ...health },
      { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
    );
  };
}
