import type { Attribution } from "@/domain/tryouts/attribution";
import type { JoinApplication } from "@/domain/tryouts/join-request";
import type { SubmissionLocale } from "@/domain/tryouts/tryout-application";
import { SubmissionError } from "./submission-error";
import { HONEYPOT_FIELD } from "./submit-tryout-application";

const JOIN_ENDPOINT = "/api/join";

interface SubmitOptions {
  locale: SubmissionLocale;
  attribution: Attribution;
  honeypot?: string;
}

export async function submitJoinApplication(
  application: JoinApplication,
  { locale, attribution, honeypot = "" }: SubmitOptions,
): Promise<void> {
  const response = await fetch(JOIN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...application, ...attribution, locale, [HONEYPOT_FIELD]: honeypot }),
  });

  if (!response.ok) throw SubmissionError.fromStatus(response.status);
}
