import type { APIRoute } from "astro";
import { createRunJobsHandler } from "@/infrastructure/admin/run-jobs-handler";
import { runSchedule } from "@/infrastructure/cron/scheduled-runs";

const handle = createRunJobsHandler({ run: runSchedule });

export const POST: APIRoute = ({ request, locals }) => handle(request, locals.adminEmail);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
