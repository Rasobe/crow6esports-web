import type { CollaborationProposal } from "@/domain/collaborations/collaboration";
import { HONEYPOT_FIELD } from "@/ui/features/tryouts/api/submit-tryout-application";

const COLLABORATE_ENDPOINT = "/api/collaborate";
const FORBIDDEN = 403;
const TOO_MANY_REQUESTS = 429;

export type CollaborationFailure = "rate_limited" | "blocked" | "submit_failed";

export class CollaborationError extends Error {
  constructor(readonly reason: CollaborationFailure) {
    super(`Collaboration submission failed: ${reason}`);
  }
}

const failureFor = (status: number): CollaborationFailure => {
  if (status === TOO_MANY_REQUESTS) return "rate_limited";
  if (status === FORBIDDEN) return "blocked";
  return "submit_failed";
};

export async function submitCollaboration(
  proposal: CollaborationProposal,
  honeypot = "",
): Promise<void> {
  const response = await fetch(COLLABORATE_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...proposal, [HONEYPOT_FIELD]: honeypot }),
  });
  if (!response.ok) throw new CollaborationError(failureFor(response.status));
}
