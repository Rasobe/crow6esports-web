import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createReminderPreferenceHandler } from "@/infrastructure/players/profile-handlers";

const handleReminders = createReminderPreferenceHandler();

export const POST: APIRoute = ({ request, cookies }) =>
  handleReminders(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
