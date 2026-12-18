import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createSmallLogoHandler } from "@/infrastructure/pickem/team-logo-handlers";

const handleSmallLogo = createSmallLogoHandler({
  getRepository: () => container.pickemRepository,
  getStore: () => container.teamLogoStore,
});

export const POST: APIRoute = ({ request }) => handleSmallLogo(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
