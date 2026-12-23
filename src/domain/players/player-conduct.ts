import type { TournamentStatus } from "@/domain/tournaments/tournament";
import type { EntryStatus } from "@/domain/tournaments/registration";

/** Lo que ha hecho un jugador en los torneos y el staff quiere saber antes de contar con él. */
export const INCIDENT_KINDS = ["no_check_in", "disqualified", "muted"] as const;
export type IncidentKind = (typeof INCIDENT_KINDS)[number];

export interface ConductIncident {
  kind: IncidentKind;
  tournament: { slug: string; name: string };
  /** Con qué equipo; null en un silencio, que es de la persona. */
  entryName: string | null;
  reason: string | null;
  /** Cuándo pasó; si no hizo check-in, cuándo empezaba el torneo. */
  at: string;
}

/** Una inscripción del jugador, con lo justo para saber cómo acabó. */
export interface PlayerEntryRecord {
  tournament: { slug: string; name: string; status: TournamentStatus; startsAt: string };
  entryName: string;
  status: EntryStatus;
  checkedInAt: string | null;
  disqualifiedAt: string | null;
}

export interface PlayerMuteRecord {
  tournament: { slug: string; name: string };
  reason: string | null;
  mutedAt: string;
}

const hasStarted = (status: TournamentStatus) => status === "live" || status === "finished";

/** Los más recientes primero. La descalificación manda: no se cuenta además la falta de check-in. */
export function conductIncidents(
  entries: readonly PlayerEntryRecord[],
  mutes: readonly PlayerMuteRecord[],
): ConductIncident[] {
  const fromEntries = entries.flatMap((entry): ConductIncident[] => {
    const { slug, name, status, startsAt } = entry.tournament;
    const base = { tournament: { slug, name }, entryName: entry.entryName, reason: null };
    if (entry.disqualifiedAt) return [{ ...base, kind: "disqualified", at: entry.disqualifiedAt }];
    return hasStarted(status) && entry.status === "accepted" && !entry.checkedInAt
      ? [{ ...base, kind: "no_check_in", at: startsAt }]
      : [];
  });
  const fromMutes = mutes.map(({ tournament, reason, mutedAt }): ConductIncident => ({
    kind: "muted",
    tournament,
    entryName: null,
    reason,
    at: mutedAt,
  }));
  return [...fromEntries, ...fromMutes].sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );
}
