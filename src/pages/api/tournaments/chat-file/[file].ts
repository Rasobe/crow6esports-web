import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { readChatFile } from "@/infrastructure/tournaments/chat-handlers";

export const GET: APIRoute = ({ params, request, cookies }) =>
  readChatFile(
    params.file,
    container.createPlayerContext(request, cookies)?.chatFor() ?? null,
    () => container.evidenceFiles,
  );

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
