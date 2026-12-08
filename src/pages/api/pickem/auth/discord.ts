import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createDiscordLoginHandler } from "@/infrastructure/pickem/play-handlers";

const handleLogin = createDiscordLoginHandler();

export const GET: APIRoute = ({ url, request, cookies }) =>
  handleLogin(url, container.createPlayerContext(request, cookies));
