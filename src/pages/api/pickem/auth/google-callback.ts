import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createGoogleCallbackHandler } from "@/infrastructure/pickem/play-handlers";

const handleCallback = createGoogleCallbackHandler();

export const GET: APIRoute = ({ url, request, cookies }) =>
  handleCallback(url, container.createPlayerContext(request, cookies));
