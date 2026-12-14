import type { RegistrationError } from "@/domain/tournaments/registration";
import {
  canChangeRoster,
  type RosterChangeRepository,
  type RosterChangeRequest,
} from "@/domain/tournaments/roster-change";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { Tournament } from "@/domain/tournaments/tournament";

export type RosterChangeResult =
  { ok: true } | { ok: false; error: RegistrationError | "wrong_status" | "unknown_entry" };

/** La base de datos vuelve a comprobarlo todo con el torneo bloqueado. */
export async function changeRoster(
  repository: Pick<TournamentAdminRepository, "listEntries">,
  rosters: RosterChangeRepository,
  tournament: Tournament,
  request: RosterChangeRequest,
): Promise<RosterChangeResult> {
  // La inscripción tiene que ser de este torneo
  const entries = await repository.listEntries(tournament);
  const entry = entries.find((item) => item.id === request.entryId);
  if (!entry) return { ok: false, error: "unknown_entry" };
  if (!canChangeRoster(tournament, entry)) return { ok: false, error: "wrong_status" };
  const error = await rosters.change(request);
  return error ? { ok: false, error } : { ok: true };
}
