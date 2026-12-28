import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { listChat, sendChat } from "@/infrastructure/tournaments/chat-handlers";

// El middleware ya exige ser admin en `/api/admin`
export const GET: APIRoute = ({ request }) => listChat(request, container.adminChat);
export const POST: APIRoute = ({ request }) =>
  sendChat(request, container.adminChat, () => container.evidenceFiles);

export const ALL: APIRoute = () =>
  new Response(null, {
    status: 405,
    headers: { Allow: "GET, POST", "Cache-Control": "no-store" },
  });
