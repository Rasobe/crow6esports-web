import type { APIContext, APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { listChat, sendChat } from "@/infrastructure/tournaments/chat-handlers";

// Quién es y si juega el partido lo comprueba la base de datos con su sesión
const chatFor = ({ request, cookies }: APIContext) =>
  container.createPlayerContext(request, cookies)?.chatFor() ?? null;

export const GET: APIRoute = (context) => listChat(context.request, chatFor(context));
export const POST: APIRoute = (context) =>
  sendChat(context.request, chatFor(context), () => container.evidenceFiles);

export const ALL: APIRoute = () =>
  new Response(null, {
    status: 405,
    headers: { Allow: "GET, POST", "Cache-Control": "no-store" },
  });
