import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createPlayerSessionHandler } from "@/infrastructure/players/profile-handlers";

const handleSession = createPlayerSessionHandler();

export const GET: APIRoute = ({ request, cookies }) =>
  handleSession(container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
