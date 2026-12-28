import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createDiscordSignInHandler } from "@/infrastructure/pickem/play-handlers";

const handleLogin = createDiscordSignInHandler();

export const GET: APIRoute = ({ url, request, cookies }) =>
  handleLogin(url, container.createPlayerContext(request, cookies));
