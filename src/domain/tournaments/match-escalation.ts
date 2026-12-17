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

/**
 * Apunta cada plazo vencido para avisar de él una sola vez, se ejecute la tarea cada minuto o cada
 * cuarto de hora, y aunque se retrase o coincidan dos ejecuciones.
 */
export interface EscalationLedger {
  /** True solo la primera vez para ese partido, motivo y vencimiento. */
  claim(matchId: string, escalation: Escalation): Promise<boolean>;
}
