import type { EventFormat, EventStatus } from "@/domain/pickem/pickem-event";
import type { SeriesSide, SeriesStatus } from "@/domain/pickem/pickem-series";
import type { EventStructure, ZoneKey } from "@/domain/pickem/pickem-stage";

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

export const STRUCTURE_LABELS: Record<EventStructure, string> = {
  bracket: "Solo cuadro",
  groups_bracket: "Grupos + playoffs",
  swiss_bracket: "Suizo + playoffs",
};

export const ZONE_LABELS: Record<ZoneKey, string> = {
  direct: "Pasa directo",
  playoffs: "A playoffs",
  eliminated: "Eliminado",
};

export const SIDE_LABELS: Record<SeriesSide, string> = {
  swiss: "Fase suiza",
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
  team_in_group: "Ese equipo ya está en un grupo: quítalo del grupo antes de borrarlo.",
  use_swiss_playoffs:
    "Este evento tiene fase suiza: el cuadro se crea con «Crear playoffs» al acabar el suizo.",
  no_swiss_stage: "Este evento no tiene fase suiza.",
  swiss_started: "Las reglas del suizo ya no se pueden cambiar: hay rondas generadas.",
  event_finished: "El evento ya ha terminado.",
  round_unfinished: "Falta el resultado de alguna serie de la ronda actual.",
  swiss_finished: "El suizo ha terminado: todos los equipos han pasado o están fuera.",
  odd_teams: "Quedan vivos un número impar de equipos: no se pueden emparejar.",
  swiss_pairing_failed: "No se ha podido emparejar la ronda. Revisa los cruces a mano.",
  swiss_unfinished: "Los playoffs se crean cuando el suizo ha terminado.",
  invalid_swiss_order: "El orden tiene que incluir a cada clasificado una sola vez.",
  use_group_playoffs:
    "Este evento tiene fase de grupos: el cuadro se crea con «Crear playoffs desde los grupos».",
  no_group_stage: "Este evento no tiene fase de grupos.",
  too_few_groups: "Hacen falta al menos 2 grupos.",
  group_too_small: "Cada grupo necesita al menos 2 equipos.",
  groups_uneven: "Todos los grupos deben tener el mismo número de equipos.",
  unknown_team: "Algún equipo está repetido o no es de este evento.",
  no_groups: "Primero reparte los equipos en grupos.",
  invalid_zones: "Los directos y los que van a playoffs no caben en el tamaño del grupo.",
  invalid_standings: "La clasificación debe incluir cada equipo del grupo una sola vez.",
  groups_pending: "Falta la clasificación final de algún grupo.",
  invalid_seed_map:
    "El mapa de seeds no es válido: una línea por seed (1=A1), seguidos desde 1, sin repetir plazas y con plazas que existan.",
  ai_invalid:
    "La respuesta de la IA no encajaba con el cuadro y no se ha guardado. Inténtalo otra vez.",
  ai_locked_groups:
    "La predicción de grupos de la IA queda fija en cuanto empieza la fase o termina algún grupo.",
  csv_too_big: "La hoja pesa demasiado: como mucho 32 KB, unos 64 equipos.",
  csv_empty: "La hoja no tiene equipos: rellena una fila por equipo debajo de la cabecera.",
  csv_too_many: "La hoja tiene más de 64 equipos.",
  csv_headers: "Faltan columnas de la plantilla. Descárgala de nuevo y copia los datos en ella.",
  invalid_sheet: "La hoja tiene errores. Súbela otra vez para ver en qué filas.",
  teams_not_draft: "Los equipos solo se importan con el evento en borrador.",
  snake_uneven:
    "Con ese número de grupos no salen grupos iguales: elige uno que divida al número de equipos.",
  ai_invalid_groups:
    "La respuesta de la IA no encajaba con los equipos de los grupos y no se ha guardado. Inténtalo otra vez.",
};

export const pickemErrorMessage = (code: string | null): string | undefined =>
  code
    ? (ERROR_MESSAGES[code] ?? "No se pudieron guardar los cambios. Inténtalo de nuevo.")
    : undefined;
