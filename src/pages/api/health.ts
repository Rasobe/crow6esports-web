import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createHealthHandler } from "@/infrastructure/http/health-handler";

const handleHealth = createHealthHandler(() => container.scheduledJobLog);

export const GET: APIRoute = () => handleHealth();

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
