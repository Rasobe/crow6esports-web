import type { APIRoute } from "astro";
import { createCollaborationHandler } from "@/infrastructure/collaborations/collaboration-handler";
import { container } from "@/infrastructure/container";
import { createBotCheck } from "@/infrastructure/http/bot-check";
import { createRateLimiter } from "@/infrastructure/http/rate-limiter";

const SUBMISSIONS_PER_WINDOW = 5;
const SUBMISSION_WINDOW_MS = 10 * 60 * 1000;

const handleCollaboration = createCollaborationHandler({
  limiter: createRateLimiter({ limit: SUBMISSIONS_PER_WINDOW, windowMs: SUBMISSION_WINDOW_MS }),
  isBot: createBotCheck(),
  getNotifier: () => container.collaborationNotifier,
});

export const POST: APIRoute = ({ request, clientAddress }) =>
  handleCollaboration(request, clientAddress);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
