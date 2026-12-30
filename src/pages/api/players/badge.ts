import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createFeaturedBadgeHandler } from "@/infrastructure/players/profile-handlers";

const handleBadge = createFeaturedBadgeHandler();

export const POST: APIRoute = ({ request, cookies }) =>
  handleBadge(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
