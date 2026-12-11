import type { AutomationReport } from "@/application/pickem/automation";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

/**
 * Las tareas programadas de Vercel llegan con `Authorization: Bearer <CRON_SECRET>`. Sin la
 * clave configurada la ruta queda cerrada: nunca se ejecuta sin comprobarla.
 */
export function createCronHandler(
  getSecret: () => string | undefined,
  job: () => Promise<AutomationReport>,
) {
  return async (request: Request): Promise<Response> => {
    const secret = getSecret();
    if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
      return json(401, { error: "unauthorized" });
    }
    try {
      return json(200, await job());
    } catch (error) {
      console.error("Pick'em automation failed", error);
      return json(500, { error: "failed" });
    }
  };
}
