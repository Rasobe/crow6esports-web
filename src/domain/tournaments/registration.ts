import { canManageTeam, type TeamMember, type TeamRole } from "@/domain/teams/team";
import { needsTeam, startersFor, type Tournament } from "./tournament";

/** Suplentes como máximo por inscripción, en cualquier modalidad de equipo. */
export const MAX_SUBSTITUTES = 2;

export const ENTRY_STATUSES = ["pending", "accepted", "waitlisted", "rejected"] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

/** Identificadores públicos de los jugadores elegidos para un torneo. */
export interface RosterSelection {
  starters: readonly string[];
  substitutes: readonly string[];
}

/** Los fallos que devuelve la base de datos al inscribirse; la web los traduce tal cual. */
export const REGISTRATION_ERRORS = [
  "login_required",
  "no_profile",
  "not_manager",
  "tournament_not_found",
  "registration_closed",
  "team_required",
  "already_registered",
  "invalid_roster",
  "player_taken",
  "entry_rejected",
  "not_accepted",
  "tournament_full",
  "roster_locked",
  /** Algún jugador del roster no tiene sus rangos verificados por el staff. */
  "not_verified",
  /** Algún jugador pasa del rango máximo del torneo. */
  "over_rank_cap",
  /** El torneo tiene rango máximo y algún jugador no tiene peak en esa modalidad. */
  "rank_missing",
  /** Algún jugador está vetado de los torneos cuando empieza este. */
  "player_banned",
] as const;
export type RegistrationError = (typeof REGISTRATION_ERRORS)[number];

export const isRegistrationError = (value: string): value is RegistrationError =>
  (REGISTRATION_ERRORS as readonly string[]).includes(value);

/** Escritura que la base de datos ha rechazado con un código conocido. */
export class RegistrationWriteError extends Error {
  constructor(readonly code: RegistrationError) {
    super(code);
    this.name = "RegistrationWriteError";
  }
}

export type RosterError =
  "wrong_starters" | "too_many_substitutes" | "duplicated_player" | "not_a_member" | "is_staff";

/**
 * Titulares justos para la modalidad, hasta 2 suplentes, sin repetir a nadie, y todos miembros
 * del equipo que juegan: el staff no entra en el roster.
 */
export function validateRoster(
  mode: Tournament["mode"],
  { starters, substitutes }: RosterSelection,
  members: readonly Pick<TeamMember, "publicId" | "plays">[],
): RosterError | null {
  if (starters.length !== startersFor(mode)) return "wrong_starters";
  if (substitutes.length > MAX_SUBSTITUTES) return "too_many_substitutes";
  const selected = [...starters, ...substitutes];
  if (new Set(selected).size !== selected.length) return "duplicated_player";
  const chosen = selected.map((id) => members.find((member) => member.publicId === id));
  if (chosen.some((member) => !member)) return "not_a_member";
  if (chosen.some((member) => !member?.plays)) return "is_staff";
  return null;
}

/** Los elegidos que ya juegan este torneo con otra inscripción activa. */
export const takenPlayers = (
  { starters, substitutes }: RosterSelection,
  activePlayerIds: ReadonlySet<string>,
): string[] => [...starters, ...substitutes].filter((id) => activePlayerIds.has(id));

/** Lleno manda sobre el tipo de aprobación: sin plaza, siempre a la lista de espera. */
export function initialEntryStatus(
  tournament: Pick<Tournament, "capacity" | "approval">,
  acceptedEntries: number,
): EntryStatus {
  if (acceptedEntries >= tournament.capacity) return "waitlisted";
  return tournament.approval === "manual" ? "pending" : "accepted";
}

export const isPastDeadline = (
  { registrationClosesAt }: Pick<Tournament, "registrationClosesAt">,
  now: Date,
): boolean => registrationClosesAt !== null && Date.parse(registrationClosesAt) <= now.getTime();

/** El staff la ha abierto y no ha pasado la fecha límite. */
export const isRegistrationOpen = (
  tournament: Pick<Tournament, "status" | "registrationClosesAt">,
  now: Date,
): boolean => tournament.status === "registration" && !isPastDeadline(tournament, now);

/** Lo que se enseña al público: pasado el plazo, la inscripción ya no sale como abierta. */
export const publicStatus = (
  tournament: Pick<Tournament, "status" | "registrationClosesAt">,
  now: Date,
): Tournament["status"] | "registration_closed" =>
  tournament.status === "registration" && isPastDeadline(tournament, now)
    ? "registration_closed"
    : tournament.status;

/** Quién puede inscribir a un equipo: su dueño o un manager, con la inscripción abierta. */
export const canRegisterTeam = (
  tournament: Pick<Tournament, "mode" | "status" | "registrationClosesAt">,
  role: TeamRole | null,
  now: Date,
): boolean =>
  isRegistrationOpen(tournament, now) && needsTeam(tournament.mode) && canManageTeam(role);

/** Aceptado, con el check-in abierto y sin hacerlo: si no lo hace, no juega. */
export const needsCheckIn = (
  tournamentStatus: Tournament["status"],
  entry: { status: EntryStatus; checkedInAt: string | null },
): boolean =>
  tournamentStatus === "check_in" && entry.status === "accepted" && entry.checkedInAt === null;

/** Retirarse es posible hasta que empieza el torneo; después decide el admin. */
export const canWithdraw = (
  tournament: Pick<Tournament, "status">,
  entryStatus: EntryStatus,
): boolean =>
  (tournament.status === "registration" || tournament.status === "check_in") &&
  entryStatus !== "rejected";
