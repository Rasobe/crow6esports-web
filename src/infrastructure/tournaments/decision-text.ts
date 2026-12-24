import type { AdminCall } from "@/domain/tournaments/admin-call";
import type { NewDecision } from "@/domain/tournaments/decision";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Tournament, TournamentStatus } from "@/domain/tournaments/tournament";
import { isoToMadridLocal } from "@/infrastructure/pickem/madrid-time";

/** El torneo tal como está en un momento, para comparar antes y después de una acción. */
export interface TournamentSnapshot {
  tournament: Tournament;
  entries: readonly TournamentEntry[];
  matches: readonly TournamentMatch[];
  calls: readonly AdminCall[];
}

type Fields = Record<string, string>;
type Described = Pick<NewDecision, "matchId" | "summary">;

const STATUS_TEXT: Record<TournamentStatus, string> = {
  draft: "Vuelve a borrador",
  registration: "Abre la inscripción",
  check_in: "Abre el check-in",
  live: "Reabre el torneo",
  finished: "Termina el torneo",
};

const timeText = (iso: string | null) =>
  iso ? isoToMadridLocal(iso).replace("T", " ") : "sin hora";

const APPROVAL_TEXT = { auto: "automática", manual: "manual" } as const;

function settingsText(before: Tournament, after: Tournament): string | null {
  const values = [
    ["nombre", before.name, after.name],
    ["plazas", before.capacity, after.capacity],
    ["empieza", timeText(before.startsAt), timeText(after.startsAt)],
    [
      "cierre de inscripción",
      timeText(before.registrationClosesAt),
      timeText(after.registrationClosesAt),
    ],
    ["segundo día", timeText(before.secondDayStartsAt), timeText(after.secondDayStartsAt)],
    ["cortesía", `${before.courtesyMinutes} min`, `${after.courtesyMinutes} min`],
    ["aprobación", APPROVAL_TEXT[before.approval], APPROVAL_TEXT[after.approval]],
    ["directo", before.streamUrl ?? "ninguno", after.streamUrl ?? "ninguno"],
  ] as const;
  const changes = values
    .filter(([, old, current]) => old !== current)
    .map(([label, old, current]) => `${label}: ${old} → ${current}`);
  if (before.rules !== after.rules) changes.push("cambia las normas");
  return changes.length > 0 ? `Ajustes. ${changes.join("; ")}` : null;
}

/**
 * Qué ha cambiado una acción del panel, en una frase. Null si no ha cambiado nada, como al pulsar
 * dos veces, o si no es una decisión.
 */
export function describeDecision(
  fields: Fields,
  before: TournamentSnapshot,
  after: TournamentSnapshot,
): Described | null {
  const nameOf = (id: string | null) =>
    [...after.entries, ...before.entries].find((entry) => entry.id === id)?.name ?? "?";
  const inMatch = (text: (old: TournamentMatch, current: TournamentMatch) => string | null) => {
    const old = before.matches.find((match) => match.id === fields.matchId);
    const current = after.matches.find((match) => match.id === fields.matchId);
    const summary = old && current && text(old, current);
    return summary ? { matchId: current.id, summary } : null;
  };
  const scoreText = (match: TournamentMatch) =>
    `${nameOf(match.teamAId)} ${match.scoreA}-${match.scoreB} ${nameOf(match.teamBId)}`;
  const versus = (match: TournamentMatch) => `${nameOf(match.teamAId)} vs ${nameOf(match.teamBId)}`;
  const general = (summary: string | null): Described | null =>
    summary ? { matchId: null, summary } : null;

  const oldEntry = before.entries.find((entry) => entry.id === fields.entryId);
  const entry = after.entries.find((item) => item.id === fields.entryId);
  const forEntry = (label: string, stateOf: (item: TournamentEntry) => string | boolean) =>
    general(
      oldEntry && entry && stateOf(oldEntry) !== stateOf(entry) ? `${label}: ${entry.name}` : null,
    );
  const statusOf = (item: TournamentEntry) => item.status;
  // La hora no cuenta: marcarlo otra vez no es otra decisión
  const isCheckedIn = (item: TournamentEntry) => item.checkedInAt !== null;
  const isOut = (item: TournamentEntry) => item.disqualifiedAt !== null;

  switch (fields.intent) {
    case "result":
    case "accept_report":
      return inMatch((old, current) => {
        const isSame =
          old.scoreA === current.scoreA &&
          old.scoreB === current.scoreB &&
          old.isForfeit === current.isForfeit;
        if (isSame) return null;
        if (old.scoreA !== null) {
          const forfeit = old.isForfeit ? " sin jugar" : "";
          return `Corrige el resultado: ${scoreText(current)} (antes ${old.scoreA}-${old.scoreB}${forfeit})`;
        }
        return fields.intent === "result"
          ? `Pone el resultado: ${scoreText(current)}`
          : `Da por bueno el resultado de ${nameOf(fields.slot === "a" ? current.teamAId : current.teamBId)}: ${scoreText(current)}`;
      });
    case "match_time":
      return inMatch((old, current) =>
        timeText(old.startsAt) === timeText(current.startsAt)
          ? null
          : `Cambia la hora: ${timeText(old.startsAt)} → ${timeText(current.startsAt)}`,
      );
    case "new_room":
      return inMatch((_, current) => `Cambia la sala: ${versus(current)}`);
    case "take_call":
    case "resolve_call": {
      const call = before.calls.find((item) => item.id === fields.callId);
      const verb = fields.intent === "take_call" ? "Atiende" : "Resuelve";
      if (!call || (fields.intent === "take_call" && call.takenAt)) return null;
      return { matchId: call.matchId, summary: `${verb} la llamada de ${nameOf(call.entryId)}` };
    }
    case "disqualify":
      return forEntry("Descalifica o retira", isOut);
    case "readmit":
      return forEntry("Readmite", isOut);
    case "accept_entry":
      return forEntry("Acepta", statusOf);
    case "reject_entry":
      return forEntry("Deja fuera", statusOf);
    case "check_in":
      return forEntry("Hace el check-in", isCheckedIn);
    case "undo_check_in":
      return forEntry("Quita el check-in", isCheckedIn);
    case "drop_no_shows": {
      const dropped = after.entries.filter(
        ({ id, status }) =>
          status === "rejected" &&
          before.entries.some((item) => item.id === id && item.status === "accepted"),
      );
      return general(
        dropped.length > 0
          ? `Quita a los ausentes: ${dropped.map(({ name }) => name).join(", ")}`
          : null,
      );
    }
    case "add_test_entries": {
      const added = after.entries.length - before.entries.length;
      return general(added > 0 ? `Añade ${added} equipos de prueba` : null);
    }
    case "change_roster": {
      const playerName = (list: readonly TournamentEntry[], publicId: string | undefined) =>
        list
          .find((item) => item.id === fields.entryId)
          ?.players.find((player) => player.publicId === publicId)?.displayName;
      const playerIn = playerName(after.entries, fields.playerIn) ?? "?";
      const playerOut = playerName(before.entries, fields.playerOut);
      const wasInside = playerName(before.entries, fields.playerIn) !== undefined;
      const text = !playerOut
        ? `entra ${playerIn}`
        : wasInside
          ? `${playerIn} pasa a titular y ${playerOut} a suplente`
          : `entra ${playerIn} por ${playerOut}`;
      return general(`Cambia el roster de ${nameOf(fields.entryId ?? null)}: ${text}`);
    }
    case "settings":
      return general(settingsText(before.tournament, after.tournament));
    case "status":
      return general(STATUS_TEXT[after.tournament.status]);
    case "save_seeds":
    case "propose_seeds": {
      const seeds = (list: readonly TournamentEntry[]) =>
        list.map(({ id, seed }) => `${id}:${seed}`).join();
      const isSame = seeds(before.entries) === seeds(after.entries);
      return general(
        isSame
          ? null
          : fields.intent === "save_seeds"
            ? "Cambia los seeds"
            : "Ordena los seeds por rango",
      );
    }
    case "start":
      return general(
        `Empieza el torneo con ${after.entries.filter(({ seed }) => seed !== null).length} participantes`,
      );
    case "undo_start":
      return general("Vuelve al check-in y borra los partidos");
    case "next_round":
      return general("Genera la siguiente ronda del suizo");
    case "create_playoffs":
      return general("Crea los playoffs");
    default:
      return null;
  }
}
