import type { Attribution } from "@/domain/tryouts/attribution";
import type { JoinApplication } from "@/domain/tryouts/join-request";
import type { SubmissionLocale } from "@/domain/tryouts/tryout-application";
import { HONEYPOT_FIELD } from "./submit-tryout-application";

const JOIN_ENDPOINT = "/api/join";
const FORBIDDEN = 403;
const CONFLICT = 409;
const TOO_MANY_REQUESTS = 429;

export type JoinSubmissionFailure = "rate_limited" | "closed" | "blocked" | "submit_failed";

export class JoinSubmissionError extends Error {
  constructor(readonly reason: JoinSubmissionFailure) {
    super(`Join submission failed: ${reason}`);
  }
}

interface SubmitOptions {
  locale: SubmissionLocale;
  attribution: Attribution;
  honeypot?: string;
}

const failureFor = (status: number): JoinSubmissionFailure => {
  if (status === TOO_MANY_REQUESTS) return "rate_limited";
  if (status === FORBIDDEN) return "blocked";
  if (status === CONFLICT) return "closed";
  return "submit_failed";
};

export async function submitJoinApplication(
  application: JoinApplication,
  { locale, attribution, honeypot = "" }: SubmitOptions,
): Promise<void> {
  const response = await fetch(JOIN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...application, ...attribution, locale, [HONEYPOT_FIELD]: honeypot }),
  });

  if (!response.ok) throw new JoinSubmissionError(failureFor(response.status));
}
