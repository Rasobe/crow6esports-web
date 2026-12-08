import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createLogoutHandler } from "@/infrastructure/pickem/play-handlers";

const handleLogout = createLogoutHandler();

export const POST: APIRoute = ({ request, cookies }) =>
  handleLogout(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
