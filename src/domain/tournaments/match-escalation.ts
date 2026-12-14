import { courtesyEnd, missingTeams } from "./match-check-in";
import { conflictDeadline, reportVerdict, type MatchReport } from "./match-report";
import type { TournamentMatch } from "./tournament-bracket";

/** Por qué un plazo vencido deja el partido en manos de un admin. */
export type EscalationReason = "conflict" | "no_show";

export interface Escalation {
  reason: EscalationReason;
  /** Cuándo venció el plazo. */
  since: Date;
}

/**
 * Null si el partido no espera a un admin por un plazo vencido. Con las dos capturas no cuenta:
 * de esa disputa ya se avisó al enviarlas.
 */
export function matchEscalation(
  match: TournamentMatch,
  reports: readonly MatchReport[],
  courtesyMinutes: number,
  now: Date,
): Escalation | null {
  const { kind } = reportVerdict(reports, now);
  if (kind === "disputed") {
    if (reports.every((report) => report.evidenceFile)) return null;
    const [oldest] = reports.toSorted((a, b) => a.reportedAt.localeCompare(b.reportedAt));
    return { reason: "conflict", since: conflictDeadline(oldest!) };
  }
  if (kind !== "none" || !match.startsAt || !missingTeams(match, courtesyMinutes, now)) return null;
  return { reason: "no_show", since: courtesyEnd(match.startsAt, courtesyMinutes) };
}

export const TICK_MINUTES = 15;

/**
 * Si venció en el turno anterior de la tarea programada. Los turnos van por reloj y no se solapan,
 * así que cada plazo se avisa una sola vez sin tener que apuntarlo en ningún sitio.
 */
export function isNewSince(since: Date, now: Date): boolean {
  const turn = TICK_MINUTES * 60_000;
  const start = Math.floor(now.getTime() / turn) * turn;
  return since.getTime() > start - turn && since.getTime() <= start;
}
