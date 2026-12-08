import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createTermsHandler } from "@/infrastructure/pickem/play-handlers";

const handleTerms = createTermsHandler();

export const POST: APIRoute = ({ request, cookies }) =>
  handleTerms(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
