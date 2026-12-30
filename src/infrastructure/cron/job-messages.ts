import type { JobAlert } from "@/application/admin/scheduled-jobs";
import type { ScheduledJob } from "@/domain/admin/scheduled-jobs";
import { escapeMarkdown } from "@/infrastructure/tournaments/staff-messages";

const ALERTS_PAGE = "/admin/alerts";

/** El nombre de cada tarea para el staff, el mismo que enseña el panel. */
export const JOB_LABELS: Record<ScheduledJob, string> = {
  tournaments: "Torneos (plazos, incomparecencias y avisos)",
  pickem: "Predicciones (cierres y resultados)",
  rankReviews: "Recordatorio de verificaciones de rango",
  retention: "Borrado de datos de torneos acabados",
  announcements: "Anuncios en el canal público de Discord",
  indexing: "Aviso de páginas nuevas a los buscadores",
  badges: "Insignias",
  pickemMorning: "Predicciones (aviso diario)",
};

/** Al canal del staff: solo al empezar a fallar y al recuperarse. */
export function jobAlertMessage({ job, transition, error }: JobAlert, siteUrl: string): string {
  const label = JOB_LABELS[job];
  if (transition === "recovered") return `✅ La tarea automática **${label}** vuelve a funcionar.`;
  return [
    `❌ La tarea automática **${label}** ha fallado.`,
    ...(error ? [`> ${escapeMarkdown(error)}`] : []),
    `Se reintenta sola en el siguiente turno. Estado: ${siteUrl}${ALERTS_PAGE}`,
  ].join("\n");
}
