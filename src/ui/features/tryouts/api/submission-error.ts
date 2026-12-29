export type SubmissionFailure = "rate_limited" | "closed" | "blocked" | "submit_failed";

const FAILURES: Partial<Record<number, SubmissionFailure>> = {
  403: "blocked",
  409: "closed",
  429: "rate_limited",
};

/** Una solicitud que el servidor no ha aceptado, con el motivo que se le cuenta a la persona. */
export class SubmissionError extends Error {
  constructor(readonly reason: SubmissionFailure) {
    super(`Submission failed: ${reason}`);
  }

  static fromStatus(status: number) {
    return new SubmissionError(FAILURES[status] ?? "submit_failed");
  }
}
