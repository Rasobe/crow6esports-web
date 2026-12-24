import type { APIRoute } from "astro";
import { isRecruitmentPathOpen } from "@/application/tryouts/recruitment";
import { container } from "@/infrastructure/container";
import { createBotCheck } from "@/infrastructure/http/bot-check";
import { createRateLimiter } from "@/infrastructure/http/rate-limiter";
import { createJoinHandler } from "@/infrastructure/tryouts/join-handler";

const SUBMISSIONS_PER_WINDOW = 5;
const SUBMISSION_WINDOW_MS = 10 * 60 * 1000;

const handleJoin = createJoinHandler({
  limiter: createRateLimiter({ limit: SUBMISSIONS_PER_WINDOW, windowMs: SUBMISSION_WINDOW_MS }),
  isBot: createBotCheck(),
  isOpen: (path) => isRecruitmentPathOpen(container.recruitmentRepository, path, new Date()),
  getRepository: () => container.joinRequestRepository,
  getNotifier: () => container.joinNotifier,
});

export const POST: APIRoute = ({ request, clientAddress }) => handleJoin(request, clientAddress);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
