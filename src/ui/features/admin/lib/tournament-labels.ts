import type { SeriesSide } from "@/domain/brackets/series";
import type { SwissStatus } from "@/domain/brackets/swiss";
import type { EntryStatus } from "@/domain/tournaments/registration";
import type {
  ApprovalMode,
  TournamentFormat,
  TournamentStatus,
} from "@/domain/tournaments/tournament";

export const TOURNAMENT_FORMAT_LABELS: Record<TournamentFormat, string> = {
  single_elim: "Eliminación simple",
  double_elim: "Doble eliminación",
  swiss: "Suizo + playoffs",
};

export const TOURNAMENT_STATUS_LABELS: Record<TournamentStatus, string> = {
  draft: "Borrador",
  registration: "Inscripción",
  check_in: "Check-in",
  live: "En juego",
  finished: "Terminado",
};

export const APPROVAL_LABELS: Record<ApprovalMode, string> = {
  auto: "Automática",
  manual: "La revisa un admin",
};

export const ENTRY_STATUS_LABELS: Record<EntryStatus, string> = {
  pending: "Pendiente",
  accepted: "Aceptado",
  waitlisted: "En espera",
  rejected: "Fuera",
};

export const SWISS_STATUS_LABELS: Record<SwissStatus, string> = {
  alive: "En juego",
  advanced: "Clasificado",
  eliminated: "Eliminado",
};

export const MATCH_SIDE_LABELS: Record<SeriesSide, string> = {
  swiss: "Suizo",
  upper: "Cuadro superior",
  lower: "Cuadro inferior",
  final: "Final",
};

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Revisa los datos: falta alguno o no es válido.",
  invalid_capacity:
    "Plazas no válidas: mínimo 4; máximo 64 en eliminación simple, 256 en doble y 16 por grupo en suizo.",
  slug_taken: "Ya existe un torneo con ese enlace. Prueba con otro nombre.",
  reason_required: "Escribe el motivo (de 3 a 200 letras): queda en el registro.",
  not_logged: "El cambio está hecho, pero no se ha podido apuntar en el registro de decisiones.",
  wrong_status: "Esa acción no se puede hacer en el estado actual del torneo.",
  registration_closed: "El torneo ya ha empezado: las inscripciones están cerradas.",
  tournament_not_found: "El torneo no existe o está en borrador.",
  unknown_entry: "Esa inscripción ya no existe.",
  not_accepted: "Solo hacen check-in los equipos aceptados.",
  not_private: "Los equipos de prueba solo se pueden añadir a un torneo privado.",
  tournament_full: "No quedan plazas: deja fuera a alguien o amplía las plazas.",
  player_taken: "Ese jugador, o alguno de ese equipo, ya juega o ha jugado este torneo con otro.",
  invalid_roster:
    "Ese cambio no se puede hacer: el roster ha cambiado o ese jugador ya no está disponible. Míralo otra vez.",
  not_enough_entries:
    "No hay bastantes equipos: 2 en eliminación simple, 4 en doble y 4 por grupo en suizo.",
  no_champion: "Aún no hay campeón: falta el resultado de la final.",
  matches_played: "Ya hay resultados: no se puede volver al check-in.",
  not_swiss: "Este torneo no tiene fase suiza.",
  not_enough_teams: "No hay bastantes equipos para otra ronda.",
  round_unfinished: "Falta algún resultado de la ronda actual.",
  swiss_finished: "El suizo ha terminado: crea los playoffs.",
  swiss_unfinished: "Los playoffs se crean cuando termina el suizo.",
  swiss_pairing_failed: "No se ha podido emparejar la ronda.",
  already_played: "Ese partido ya se ha jugado: no se puede cambiar su hora.",
  match_closed: "Ese partido ya está cerrado.",
  report_changed: "El equipo ha cambiado su resultado. Revísalo otra vez.",
  busy: "Otro cambio se ha guardado a la vez. Inténtalo otra vez.",
  not_found: "Ese partido ya no existe.",
  teams_missing: "Ese partido todavía no tiene a sus dos equipos.",
  invalid_score:
    "Marcador no válido: el ganador llega justo a las partidas necesarias (3 en un Bo5).",
  downstream_started:
    "No se puede corregir: ya se ha generado o jugado algo que depende de este partido.",
  ai_not_configured: "Falta ANTHROPIC_API_KEY en las variables de entorno.",
  ai_locked: "El cuadro ya tiene predicción o algún resultado: no se puede rehacer.",
  ai_failed: "La IA no ha respondido o no se ha podido guardar su predicción. Inténtalo otra vez.",
  ai_invalid: "La predicción de la IA no cuadraba con el cuadro. Inténtalo otra vez.",
  confirm_name: "Escribe el nombre exacto del torneo para borrarlo.",
};

export const tournamentErrorMessage = (code: string | null): string | undefined =>
  code
    ? (ERROR_MESSAGES[code] ?? "No se pudieron guardar los cambios. Inténtalo de nuevo.")
    : undefined;
