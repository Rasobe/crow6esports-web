import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createPickemEventHandler } from "@/infrastructure/pickem/pickem-admin-handlers";

const handleCreate = createPickemEventHandler({
  getRepository: () => container.pickemRepository,
  getStageRepository: () => container.pickemStageRepository,
  createId: () => crypto.randomUUID(),
});

export const POST: APIRoute = ({ request }) => handleCreate(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
