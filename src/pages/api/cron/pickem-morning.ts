import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { runSchedule } from "@/infrastructure/cron/scheduled-runs";
import { createCronHandler } from "@/infrastructure/http/cron-handler";

const handle = createCronHandler(
  () => container.cronSecret,
  () => runSchedule("morning"),
);

export const GET: APIRoute = ({ request }) => handle(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
