import type { EventFormat, EventStatus } from "@/domain/pickem/pickem-event";
import type { BracketSide, SeriesStatus } from "@/domain/pickem/pickem-series";

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  draft: "Borrador",
  open: "Abierto a predicciones",
  live: "En directo",
  finished: "Terminado",
};

export const FORMAT_LABELS: Record<EventFormat, string> = {
  single_elim: "Eliminación simple",
  double_elim: "Doble eliminación",
};

export const SIDE_LABELS: Record<BracketSide, string> = {
  upper: "Upper bracket",
  lower: "Lower bracket",
  final: "Gran final",
};

export const SERIES_STATUS_LABELS: Record<SeriesStatus, string> = {
  pending: "Pendiente",
  live: "En juego",
  finished: "Terminada",
};

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Los datos no son válidos. Revisa el formulario.",
  slug_taken: "Ya existe un evento con ese slug.",
  duplicate: "Ya hay un equipo con ese seed o ese nombre.",
  bracket_exists: "El cuadro ya está generado: los equipos no se pueden cambiar.",
  delete_not_draft: "Solo se pueden borrar los eventos en borrador.",
  event_not_draft: "El cuadro solo se genera con el evento en borrador.",
  not_enough_teams: "Faltan equipos: hacen falta al menos 4 en doble eliminación y 2 en simple.",
  invalid_seeds: "Los seeds deben ir de 1 al número de equipos, sin huecos.",
  results_exist: "Ya hay series jugadas: el cuadro no se puede rehacer.",
  teams_missing: "La serie aún no tiene los dos equipos.",
  invalid_score: "El marcador no encaja con el formato de la serie.",
  downstream_started: "La siguiente serie ya ha empezado: no se puede cambiar quién pasa.",
  already_played: "La serie ya se jugó: no se puede cambiar su formato.",
  not_found: "No se encontró la serie.",
  feeder_pending:
    "Ese hueco aún depende de una serie sin jugar: mete su resultado o cambia de dónde cae el perdedor.",
  invalid_teams: "Elige dos equipos distintos del evento.",
  discord_not_configured: "Falta DISCORD_PICKEM_WEBHOOK_URL en las variables de entorno.",
  nothing_to_announce:
    "Hoy no quedan series abiertas con hora: pon la hora de inicio para poder anunciarlas.",
  final_not_played: "La gran final aún no tiene resultado: mételo antes de cerrar el torneo.",
  teams_exist: "El evento ya tiene equipos: la importación solo funciona con el evento vacío.",
  import_unreadable:
    "No se pudo leer esa página. Pega la dirección del torneo en Liquipedia (liquipedia.net/rocketleague/...).",
  import_failed: "Liquipedia no ha respondido. Espera un minuto y vuelve a intentarlo.",
  no_teams: "La página no tiene la lista de participantes todavía.",
  bad_seeds: "Los seeds de la página no están completos: revisa la tabla de seeding en Liquipedia.",
  incomplete_rosters: "Algún equipo no tiene 3 jugadores en Liquipedia todavía.",
  invalid_logo: "No se pudo usar esa imagen. Prueba con un PNG, JPG o WebP.",
  ai_not_configured: "Falta ANTHROPIC_API_KEY en las variables de entorno.",
  ai_locked: "La predicción de la IA queda fija en cuanto empieza la primera serie.",
  ai_nothing_open:
    "No hay series abiertas con los dos equipos decididos: la IA no tiene nada que actualizar.",
  ai_failed: "La IA no ha respondido a tiempo o ha dado un error. Inténtalo otra vez.",
  ai_invalid:
    "La respuesta de la IA no encajaba con el cuadro y no se ha guardado. Inténtalo otra vez.",
};

export const pickemErrorMessage = (code: string | null): string | undefined =>
  code
    ? (ERROR_MESSAGES[code] ?? "No se pudieron guardar los cambios. Inténtalo de nuevo.")
    : undefined;
