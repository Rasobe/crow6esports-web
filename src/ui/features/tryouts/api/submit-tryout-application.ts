import type { Attribution } from "@/domain/tryouts/attribution";
import type { SubmissionLocale, TryoutApplication } from "@/domain/tryouts/tryout-application";

const CONTACT_ENDPOINT = "/api/contact";
const FORBIDDEN = 403;
const TOO_MANY_REQUESTS = 429;

export type TryoutSubmissionFailure = "rate_limited" | "blocked" | "submit_failed";

export class TryoutSubmissionError extends Error {
  constructor(readonly reason: TryoutSubmissionFailure) {
    super(`Tryout submission failed: ${reason}`);
  }
}

/** Nombre del campo trampa; debe coincidir con el que comprueba el endpoint. */
export const HONEYPOT_FIELD = "website";

interface SubmitOptions {
  locale: SubmissionLocale;
  attribution: Attribution;
  honeypot?: string;
}

const failureFor = (status: number): TryoutSubmissionFailure => {
  if (status === TOO_MANY_REQUESTS) return "rate_limited";
  if (status === FORBIDDEN) return "blocked";
  return "submit_failed";
};

export async function submitTryoutApplication(
  application: TryoutApplication,
  { locale, attribution, honeypot = "" }: SubmitOptions,
): Promise<void> {
  const response = await fetch(CONTACT_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...application, ...attribution, locale, [HONEYPOT_FIELD]: honeypot }),
  });

  if (!response.ok) throw new TryoutSubmissionError(failureFor(response.status));
}
