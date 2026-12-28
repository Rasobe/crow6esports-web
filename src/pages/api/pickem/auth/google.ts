import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createGoogleSignInHandler } from "@/infrastructure/pickem/play-handlers";

const handleLogin = createGoogleSignInHandler();

export const GET: APIRoute = ({ url, request, cookies }) =>
  handleLogin(url, container.createPlayerContext(request, cookies));
