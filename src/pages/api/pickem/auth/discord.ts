import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createSignInHandler } from "@/infrastructure/pickem/play-handlers";

const handleLogin = createSignInHandler("discord");

export const GET: APIRoute = ({ url, request, cookies }) =>
  handleLogin(url, container.createPlayerContext(request, cookies));
