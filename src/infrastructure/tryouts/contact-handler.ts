import { submitTryoutApplication } from "@/application/tryouts/submit-tryout-application";
import type { TryoutNotifier } from "@/domain/tryouts/tryout-notifier";
import type { TryoutRepository } from "@/domain/tryouts/tryout-repository";
import type { BotCheck } from "@/infrastructure/http/bot-check";
import type { RateLimiter } from "@/infrastructure/http/rate-limiter";
import { jsonResponse, readSubmission } from "./submission-request";
import { tryoutSubmissionSchema } from "./tryout-application.schema";

export { HONEYPOT_FIELD } from "./submission-request";

interface ContactHandlerDeps {
  limiter: RateLimiter;
  isBot: BotCheck;
  /** Si los tryouts están abiertos ahora: con la vía cerrada no se acepta ninguna solicitud. */
  isOpen: () => Promise<boolean>;
  /** Se resuelven en cada envío para no exigir la configuración externa al arrancar. */
  getRepository: () => TryoutRepository;
  getNotifier: () => TryoutNotifier;
}

export function createContactHandler({
  limiter,
  isBot,
  isOpen,
  getRepository,
  getNotifier,
}: ContactHandlerDeps) {
  return async (request: Request, clientAddress: string): Promise<Response> => {
    const submission = await readSubmission(request, clientAddress, {
      limiter,
      isBot,
      schema: tryoutSubmissionSchema,
    });
    if (!submission.ok) return submission.response;

    const { locale, sourcePage, referrer, utmSource, utmMedium, utmCampaign, ...application } =
      submission.data;
    const attribution = { sourcePage, referrer, utmSource, utmMedium, utmCampaign };

    try {
      if (!(await isOpen())) return jsonResponse({ error: "closed" }, 409);
      await submitTryoutApplication(
        {
          repository: getRepository(),
          // Resolución diferida: una configuración de correo ausente no debe impedir guardar
          notifier: { notify: (submitted) => getNotifier().notify(submitted) },
          onNotificationFailure: (error) =>
            console.error("Tryout application stored but the email could not be sent", error),
        },
        application,
        locale,
        attribution,
      );
      return jsonResponse({ success: true }, 200);
    } catch (error) {
      console.error("Tryout application could not be stored", error);
      return jsonResponse({ error: "persist_failed" }, 500);
    }
  };
}
