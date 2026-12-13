import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createTeamLogoUploadHandler } from "@/infrastructure/teams/team-handlers";

const handleUpload = createTeamLogoUploadHandler(() => container.teamLogoFiles);

export const POST: APIRoute = ({ request, cookies }) =>
  handleUpload(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
