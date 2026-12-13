import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createTeamActionHandler } from "@/infrastructure/teams/team-handlers";

const handleAction = createTeamActionHandler();

export const POST: APIRoute = ({ request, cookies }) =>
  handleAction(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
