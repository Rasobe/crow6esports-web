import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createProfileDetailsHandler } from "@/infrastructure/players/profile-handlers";

const handleProfile = createProfileDetailsHandler();

export const POST: APIRoute = ({ request, cookies }) =>
  handleProfile(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
