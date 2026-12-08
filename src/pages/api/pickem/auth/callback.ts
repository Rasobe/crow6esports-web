import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createDiscordCallbackHandler } from "@/infrastructure/pickem/play-handlers";

const handleCallback = createDiscordCallbackHandler();

export const GET: APIRoute = ({ url, request, cookies }) =>
  handleCallback(url, container.createPlayerContext(request, cookies));
