import type { BestOf, BracketFormat, BracketSide } from "@/domain/brackets/series";
import type { SwissRules } from "@/domain/brackets/swiss";
import type { Playlist } from "@/domain/players/rl-profile";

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
  rules: string;
  streamUrl: string | null;
  bestOf: Record<BracketSide | "swiss", BestOf>;
  /** Solo cuenta en doble eliminación. */
  grandFinalReset: boolean;
  /** Null si el formato no es suizo. */
  swiss: TournamentSwiss | null;
}

const STARTERS: Record<Playlist, number> = { "1v1": 1, "2v2": 2, "3v3": 3 };

/** Cuántos titulares juegan en cada modalidad. */
export const startersFor = (mode: Playlist): number => STARTERS[mode];

/** En 1v1 se inscribe el jugador; en el resto, un equipo. */
export const needsTeam = (mode: Playlist): boolean => mode !== "1v1";

export const nextTournamentStatus = (status: TournamentStatus): TournamentStatus | null =>
  TOURNAMENT_STATUSES[TOURNAMENT_STATUSES.indexOf(status) + 1] ?? null;
