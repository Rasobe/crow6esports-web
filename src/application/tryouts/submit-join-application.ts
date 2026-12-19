import type { Attribution } from "@/domain/tryouts/attribution";
import type {
  JoinApplication,
  JoinNotifier,
  JoinRequestRepository,
} from "@/domain/tryouts/join-request";
import type { SubmissionLocale } from "@/domain/tryouts/tryout-application";

interface SubmitJoinDeps {
  repository: JoinRequestRepository;
  notifier: JoinNotifier;
  /** Se llama si la solicitud se ha guardado pero el aviso no ha salido. */
  onNotificationFailure: (error: unknown) => void;
}

/**
 * Guarda la solicitud y después avisa al club. Si no se guarda, no se avisa; si el aviso falla,
 * la solicitud se queda guardada igualmente.
 */
export async function submitJoinApplication(
  { repository, notifier, onNotificationFailure }: SubmitJoinDeps,
  application: JoinApplication,
  locale: SubmissionLocale,
  attribution: Attribution = {},
): Promise<void> {
  await repository.save(application, locale, attribution);
  try {
    await notifier.notify(application);
  } catch (error) {
    onNotificationFailure(error);
  }
}
