import type { BestOf, BracketFormat, BracketSide } from "@/domain/brackets/series";
import type { SwissRules } from "@/domain/brackets/swiss";
import {
  isAboveRank,
  type DeclaredRank,
  type Playlist,
  type RlRank,
} from "@/domain/players/rl-profile";
import type { TournamentLogo } from "./tournament-logo";

export const TOURNAMENT_FORMATS = ["single_elim", "double_elim", "swiss"] as const;
export type TournamentFormat = (typeof TOURNAMENT_FORMATS)[number];

/** En orden: un torneo avanza siempre al estado siguiente. */
export const TOURNAMENT_STATUSES = [
  "draft",
  "registration",
  "check_in",
  "live",
  "finished",
] as const;
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number];

/** `auto` acepta al inscribirse; `manual` deja la inscripción pendiente del admin. */
export const APPROVAL_MODES = ["auto", "manual"] as const;
export type ApprovalMode = (typeof APPROVAL_MODES)[number];

/** Fase suiza previa al cuadro; con 2 grupos, cada uno juega su propio suizo. */
export interface TournamentSwiss extends SwissRules {
  groups: 1 | 2;
  playoffFormat: BracketFormat;
}

export interface Tournament {
  id: string;
  /** En un torneo privado incluye un código que no se puede adivinar. */
  slug: string;
  name: string;
  mode: Playlist;
  format: TournamentFormat;
  capacity: number;
  isPrivate: boolean;
  approval: ApprovalMode;
  status: TournamentStatus;
  /** ISO 8601. */
  startsAt: string;
  /** ISO 8601. Desde entonces nadie se inscribe ni cambia sus jugadores. Null si no hay límite. */
  registrationClosesAt: string | null;
  /** ISO 8601. Cuándo empiezan las últimas series si se juega en dos días. Null si es en uno. */
  secondDayStartsAt: string | null;
  rules: string;
  streamUrl: string | null;
  /** Lo que se espera a un equipo desde la hora del partido. */
  courtesyMinutes: number;
  bestOf: Record<BracketSide | "swiss", BestOf>;
  /** Solo cuenta en doble eliminación. */
  grandFinalReset: boolean;
  /** Null si el formato no es suizo. */
  swiss: TournamentSwiss | null;
  /**
   * El peak más alto permitido en la modalidad del torneo, para torneos por niveles. Null si no
   * hay límite. Lo comprueba la base de datos al inscribirse con el peak verificado.
   */
  maxRank: RlRank | null;
  /** ISO 8601. Cuándo acabó; null mientras no esté acabado. */
  finishedAt: string | null;
  /** ISO 8601. Cuándo se borraron el chat y las pruebas; null si aún no. */
  dataPurgedAt: string | null;
  /** Con el patrocinador dentro, si lo hay. Null si no se ha subido. */
  logo: TournamentLogo | null;
}

export type RankCapIssue = "over_rank_cap" | "rank_missing";

/**
 * Si un jugador puede jugar un torneo con límite de rango: necesita un peak en la modalidad y que
 * no pase del límite. Null si puede o si el torneo no tiene límite.
 */
export function rankCapIssue(
  tournament: Pick<Tournament, "mode" | "maxRank">,
  ranks: readonly Pick<DeclaredRank, "playlist" | "rank">[],
): RankCapIssue | null {
  if (!tournament.maxRank) return null;
  const peak = ranks.find((rank) => rank.playlist === tournament.mode);
  if (!peak) return "rank_missing";
  return isAboveRank(peak.rank, tournament.maxRank) ? "over_rank_cap" : null;
}

const STARTERS: Record<Playlist, number> = { "1v1": 1, "2v2": 2, "3v3": 3 };

/** Cuántos titulares juegan en cada modalidad. */
export const startersFor = (mode: Playlist): number => STARTERS[mode];

/** En 1v1 se inscribe el jugador; en el resto, un equipo. */
export const needsTeam = (mode: Playlist): boolean => mode !== "1v1";

/** Los cambios de estado que el admin hace a mano; a `live` se llega al generar los partidos. */
const STATUS_CHANGES: Record<TournamentStatus, readonly TournamentStatus[]> = {
  draft: ["registration"],
  registration: ["check_in"],
  check_in: ["registration"],
  live: ["finished"],
  finished: ["live"],
};

export const canChangeStatus = (from: TournamentStatus, to: TournamentStatus): boolean =>
  STATUS_CHANGES[from].includes(to);

/** Cuánto antes de empezar se cierra la inscripción si el admin no elige otra hora. */
export const REGISTRATION_CLOSE_HOURS = 48;

/** Con menos margen que ese, la inscripción nacería cerrada: se cierra al empezar. */
export function defaultRegistrationClose(startsAt: string, now: Date): string {
  const close = new Date(Date.parse(startsAt) - REGISTRATION_CLOSE_HOURS * 60 * 60 * 1000);
  return close > now ? close.toISOString() : startsAt;
}

/** La inscripción no puede cerrarse después de empezar. */
export const isValidDeadline = ({
  startsAt,
  registrationClosesAt,
}: Pick<Tournament, "startsAt" | "registrationClosesAt">): boolean =>
  registrationClosesAt === null || Date.parse(registrationClosesAt) <= Date.parse(startsAt);

export const COURTESY_MINUTES = { min: 5, max: 60, default: 10 } as const;

export const MIN_CAPACITY = 4;
const SWISS_GROUP_SIZE = 16;

/** Plazas como máximo: 16 por grupo en suizo, 64 en eliminación simple y 256 en doble. */
export function maxCapacity(format: TournamentFormat, swissGroups: number): number {
  if (format === "swiss") return SWISS_GROUP_SIZE * swissGroups;
  return format === "single_elim" ? 64 : 256;
}

/** Los datos del torneo que se pueden cambiar después de crearlo. */
export type TournamentSettings = Pick<
  Tournament,
  | "name"
  | "capacity"
  | "approval"
  | "startsAt"
  | "registrationClosesAt"
  | "secondDayStartsAt"
  | "rules"
  | "streamUrl"
  | "courtesyMinutes"
  | "maxRank"
>;

export type NewTournament = Omit<
  Tournament,
  "id" | "status" | "finishedAt" | "dataPurgedAt" | "logo"
>;

const SLUG_BASE_MAX = 60;

/** "Copa de Ñu 2027" → "copa-de-nu-2027". */
/** Rutas fijas bajo /tournaments y su panel: un torneo con ese nombre lleva código para no taparlas. */
export const HALL_OF_FAME_SLUG = "hall-of-fame";
export const isReservedSlug = (slug: string) => [HALL_OF_FAME_SLUG, "new", "rules"].includes(slug);

export const slugFromName = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, SLUG_BASE_MAX)
    .replace(/^-+|-+$/g, "") || "torneo";

const NAME_MAX = 80;

/** El nombre de la siguiente edición: "Copa #3" → "Copa #4"; sin número, "Copa" → "Copa 2". */
export function nextEditionName(name: string): string {
  const match = /^(.*?)(\d+)(\D*)$/.exec(name);
  const next = match ? `${match[1]}${Number(match[2]) + 1}${match[3]}` : `${name} 2`;
  return next.length <= NAME_MAX ? next : name;
}
