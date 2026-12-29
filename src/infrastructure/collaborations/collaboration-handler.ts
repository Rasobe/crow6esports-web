import type { CollaborationNotifier } from "@/domain/collaborations/collaboration";
import type { BotCheck } from "@/infrastructure/http/bot-check";
import type { RateLimiter } from "@/infrastructure/http/rate-limiter";
import { jsonResponse, readSubmission } from "@/infrastructure/tryouts/submission-request";
import { collaborationSchema } from "./collaboration.schema";

interface CollaborationHandlerDeps {
  limiter: RateLimiter;
  isBot: BotCheck;
  /** Se resuelve en cada envío para no exigir la configuración del correo al arrancar. */
  getNotifier: () => CollaborationNotifier;
}

/**
 * POST /api/collaborate. La propuesta solo existe en el correo: si no sale, se dice que ha
 * fallado para que la persona pueda escribir por otra vía.
 */
export function createCollaborationHandler({
  limiter,
  isBot,
  getNotifier,
}: CollaborationHandlerDeps) {
  return async (request: Request, clientAddress: string): Promise<Response> => {
    const submission = await readSubmission(request, clientAddress, {
      limiter,
      isBot,
      schema: collaborationSchema,
    });
    if (!submission.ok) return submission.response;

    try {
      await getNotifier().notify(submission.data);
      return jsonResponse({ success: true }, 200);
    } catch (error) {
      console.error("Collaboration proposal could not be sent", error);
      return jsonResponse({ error: "send_failed" }, 502);
    }
  };
}
