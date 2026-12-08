import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createPickemSeriesHandler } from "@/infrastructure/pickem/pickem-admin-handlers";

const handleSeries = createPickemSeriesHandler({
  getRepository: () => container.pickemRepository,
  createId: () => crypto.randomUUID(),
});

export const POST: APIRoute = ({ request, params }) => handleSeries(request, params.id);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
