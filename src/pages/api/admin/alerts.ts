import type { APIRoute } from "astro";
import { countStaffAlerts } from "@/application/admin/staff-alerts";
import { loadStaffAlerts } from "@/infrastructure/admin/staff-alerts-loader";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" },
  });

/** El contador de la navegación del panel. El middleware ya ha comprobado la sesión y el rol. */
export const GET: APIRoute = async ({ locals }) => {
  if (!locals.adminRole) return json(401, { error: "unauthorized" });
  const alerts = await loadStaffAlerts(locals.adminRole, new Date());
  return json(200, { count: countStaffAlerts(alerts) });
};

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
