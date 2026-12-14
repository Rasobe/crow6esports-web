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
  /** Lo que devuelve queda en el registro de Vercel. */
  job: () => Promise<unknown>,
) {
  return async (request: Request): Promise<Response> => {
    const secret = getSecret();
    if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
      return json(401, { error: "unauthorized" });
    }
    try {
      return json(200, await job());
    } catch (error) {
      console.error("Scheduled job failed", error);
      return json(500, { error: "failed" });
    }
  };
}

/** Lanza varios trabajos en la misma tarea: si uno falla, los demás terminan igual. */
export async function runJobs(
  jobs: Record<string, () => Promise<unknown>>,
): Promise<Record<string, unknown>> {
  const names = Object.keys(jobs);
  const results = await Promise.allSettled(names.map(async (name) => jobs[name]!()));
  const failed = names.filter((name, index) => {
    const result = results[index]!;
    if (result.status === "rejected") console.error(`The ${name} job failed`, result.reason);
    return result.status === "rejected";
  });
  if (failed.length > 0) throw new Error(`Failed jobs: ${failed.join(", ")}`);
  return Object.fromEntries(
    results.map((result, index) => [
      names[index]!,
      result.status === "fulfilled" ? result.value : null,
    ]),
  );
}
