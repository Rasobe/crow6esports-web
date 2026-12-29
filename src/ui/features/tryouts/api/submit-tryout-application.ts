import type { Attribution } from "@/domain/tryouts/attribution";
import type { SubmissionLocale, TryoutApplication } from "@/domain/tryouts/tryout-application";
import { SubmissionError } from "./submission-error";

const CONTACT_ENDPOINT = "/api/contact";

/** Nombre del campo trampa; debe coincidir con el que comprueba el endpoint. */
export const HONEYPOT_FIELD = "website";

interface SubmitOptions {
  locale: SubmissionLocale;
  attribution: Attribution;
  honeypot?: string;
}

export async function submitTryoutApplication(
  application: TryoutApplication,
  { locale, attribution, honeypot = "" }: SubmitOptions,
): Promise<void> {
  const response = await fetch(CONTACT_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...application, ...attribution, locale, [HONEYPOT_FIELD]: honeypot }),
  });

  if (!response.ok) throw SubmissionError.fromStatus(response.status);
}
