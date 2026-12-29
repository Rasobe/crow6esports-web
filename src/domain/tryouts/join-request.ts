import type { Attribution } from "./attribution";
import type { RecruitmentPath } from "./recruitment-path";
import type { RequestStatus, SubmissionLocale } from "./tryout-application";
import type { TryoutReview } from "./tryout-request";

/** Las vías con formulario propio; la de jugador usa el tryout. */
export const JOIN_PATHS = [
  "staff",
  "creator",
  "game",
] as const satisfies readonly RecruitmentPath[];
export type JoinPath = (typeof JOIN_PATHS)[number];

export const isJoinPath = (value: unknown): value is JoinPath =>
  JOIN_PATHS.includes(value as JoinPath);

export const JOIN_STAFF_ROLES = [
  "coach",
  "analyst",
  "caster",
  "tournaments",
  "moderation",
  "design",
  "video",
  "social",
  "other",
] as const;
export type JoinStaffRole = (typeof JOIN_STAFF_ROLES)[number];

export const CREATOR_PLATFORMS = [
  "twitch",
  "youtube",
  "tiktok",
  "kick",
  "instagram",
  "x",
  "other",
] as const;
export type CreatorPlatform = (typeof CREATOR_PLATFORMS)[number];

/** Si viene solo o trae un equipo del otro juego. */
export const GAME_ROSTERS = ["solo", "team"] as const;
export type GameRoster = (typeof GAME_ROSTERS)[number];

export const LINKS_MAX = 500;
export const AVAILABILITY_MAX = 200;

interface JoinBase {
  discord: string;
  birthDate: string;
  country: string;
  /** Lo que ha hecho antes. */
  experience: string;
  /** Lo que quiere aportar al club. */
  motivation: string;
  availability?: string;
}

/** Lo que manda quien quiere entrar por cada vía. */
export type JoinApplication =
  | (JoinBase & { path: "staff"; staffRole: JoinStaffRole; links?: string })
  | (JoinBase & { path: "creator"; platforms: CreatorPlatform[]; links: string })
  | (JoinBase & { path: "game"; game: string; gameRoster: GameRoster; links?: string });

/** Una solicitud guardada: los datos de quien la manda (solo lectura) y la revisión del club. */
export type JoinRequest = JoinApplication &
  Attribution & {
    id: string;
    createdAt: string;
    status: RequestStatus;
    locale: SubmissionLocale;
    notes: string | null;
  };

export interface JoinRequestQuery {
  path?: JoinPath;
  status?: RequestStatus;
  page: number;
  pageSize: number;
}

export interface JoinRequestPage {
  items: JoinRequest[];
  total: number;
  page: number;
  pageSize: number;
}

/** Cuántas hay en cada estado. */
export type JoinRequestCounts = Record<RequestStatus, number>;

export interface JoinRequestRepository {
  /** La guarda con estado `new`. Falla si no se ha podido guardar. */
  save(
    application: JoinApplication,
    locale: SubmissionLocale,
    attribution: Attribution,
  ): Promise<void>;
  /** Las más nuevas primero. */
  list(query: JoinRequestQuery): Promise<JoinRequestPage>;
  /** De todas las vías o solo de una. */
  countByStatus(path?: JoinPath): Promise<JoinRequestCounts>;
  findById(id: string): Promise<JoinRequest | null>;
  /** Solo cambia la revisión. False si no existe. */
  updateReview(id: string, review: TryoutReview): Promise<boolean>;
  /** Borra la solicitud para siempre. False si no existe. */
  remove(id: string): Promise<boolean>;
}

export interface JoinNotifier {
  notify(application: JoinApplication): Promise<void>;
}
