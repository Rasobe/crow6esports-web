import type { SeriesSlot } from "@/domain/brackets/series";
import type { MatchReport } from "@/domain/tournaments/match-report";

export type ReportFormKey = "open" | "edit" | "disagree" | "add_evidence";

export interface ReportFormState {
  mine: MatchReport | undefined;
  rival: MatchReport | undefined;
  /** No coinciden y este equipo aún no ha enviado su prueba. */
  lacksEvidence: boolean;
  /** El texto del botón que abre el formulario. */
  key: ReportFormKey;
}

/** Qué le toca hacer a un equipo con el resultado según lo que ya hayan puesto los dos. */
export function reportFormState(
  reports: readonly MatchReport[],
  slot: SeriesSlot,
): ReportFormState {
  const mine = reports.find((report) => report.slot === slot);
  const rival = reports.find((report) => report.slot !== slot);
  const lacksEvidence = Boolean(mine && rival && !mine.evidenceFile);
  let key: ReportFormKey = "open";
  if (lacksEvidence) key = "add_evidence";
  else if (mine) key = "edit";
  else if (rival) key = "disagree";
  return { mine, rival, lacksEvidence, key };
}
