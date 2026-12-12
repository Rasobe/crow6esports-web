import type { APIRoute } from "astro";
import { teamsTemplateResponse } from "@/infrastructure/pickem/team-sheet-upload";

export const GET: APIRoute = () => teamsTemplateResponse();

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
