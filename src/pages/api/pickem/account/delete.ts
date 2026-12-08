import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createDeleteAccountHandler } from "@/infrastructure/pickem/play-handlers";

const handleDelete = createDeleteAccountHandler({
  getPickemRepository: () => container.pickemRepository,
  getAccountRemover: () => container.accountRemover,
});

export const POST: APIRoute = ({ request, cookies }) =>
  handleDelete(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
