import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createTeamLogoUploadHandler } from "@/infrastructure/pickem/team-logo-handlers";

const handleUpload = createTeamLogoUploadHandler({
  getRepository: () => container.pickemRepository,
  getStore: () => container.teamLogoStore,
  now: () => Date.now(),
});

export const POST: APIRoute = ({ request }) => handleUpload(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
