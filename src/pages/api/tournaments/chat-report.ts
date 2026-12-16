import { waitUntil } from "@vercel/functions";
import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { reportChat } from "@/infrastructure/tournaments/chat-handlers";

// Que juega el partido y que el mensaje es del rival lo comprueba la base de datos con su sesión
export const POST: APIRoute = ({ request, cookies }) =>
  reportChat(request, container.createPlayerContext(request, cookies)?.chatFor() ?? null, {
    getStaffNotifier: () => container.staffNotifier,
    runInBackground: waitUntil,
  });

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
