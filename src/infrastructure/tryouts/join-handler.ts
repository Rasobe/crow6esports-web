import { submitJoinApplication } from "@/application/tryouts/submit-join-application";
import type { JoinNotifier, JoinPath, JoinRequestRepository } from "@/domain/tryouts/join-request";
import type { BotCheck } from "@/infrastructure/http/bot-check";
import type { RateLimiter } from "@/infrastructure/http/rate-limiter";
import { joinSubmissionSchema } from "./join-application.schema";
import { jsonResponse, readSubmission } from "./submission-request";

interface JoinHandlerDeps {
  limiter: RateLimiter;
  isBot: BotCheck;
  /** Si la vía acepta solicitudes ahora mismo. */
  isOpen: (path: JoinPath) => Promise<boolean>;
  getRepository: () => JoinRequestRepository;
  getNotifier: () => JoinNotifier;
}

/** POST /api/join: una solicitud de staff, creador de contenido o nuevo juego. */
export function createJoinHandler({
  limiter,
  isBot,
  isOpen,
  getRepository,
  getNotifier,
}: JoinHandlerDeps) {
  return async (request: Request, clientAddress: string): Promise<Response> => {
    const submission = await readSubmission(request, clientAddress, {
      limiter,
      isBot,
      schema: joinSubmissionSchema,
    });
    if (!submission.ok) return submission.response;

    const { locale, sourcePage, referrer, utmSource, utmMedium, utmCampaign, ...application } =
      submission.data;
    const attribution = { sourcePage, referrer, utmSource, utmMedium, utmCampaign };

    try {
      if (!(await isOpen(application.path))) return jsonResponse({ error: "closed" }, 409);
      await submitJoinApplication(
        {
          repository: getRepository(),
          notifier: { notify: (submitted) => getNotifier().notify(submitted) },
          onNotificationFailure: (error) =>
            console.error("Join request stored but the email could not be sent", error),
        },
        application,
        locale,
        attribution,
      );
      return jsonResponse({ success: true }, 200);
    } catch (error) {
      console.error("Join request could not be stored", error);
      return jsonResponse({ error: "persist_failed" }, 500);
    }
  };
}
