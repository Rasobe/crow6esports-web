import type { TournamentAlerts } from "@/application/admin/staff-alerts";
import type { CallReason } from "@/domain/tournaments/admin-call";
import { numberMatches } from "@/domain/tournaments/match-number";
import { gameHref, replaysPath } from "./game-inbox";

export type AlertCardKind =
  "disputed" | "missing" | "both_missing" | "call" | "call_taken" | "chat" | "replays";
/** "done": ya lo atiende alguien, se ve pero no apremia. */
export type AlertTone = "danger" | "warning" | "info" | "done";

/** Un aviso de un torneo, listo para pintarlo como tarjeta. */
export interface AlertCard {
  kind: AlertCardKind;
  tone: AlertTone;
  /** Null en los avisos del chat, que son de todo el torneo. */
  matchNumber: number | null;
  /** Los dos equipos del partido; null si aún falta alguno o no va de un partido. */
  teams: readonly [string, string] | null;
  /** El equipo del que va el aviso: el que falta o el que llama. */
  subject: string | null;
  reason: CallReason | null;
  /** Mensajes reportados o repeticiones por revisar. */
  count: number;
  /** Desde cuándo: la llamada, la hora del partido, el último mensaje reportado o la primera repetición. */
  since: string | null;
  message: string | null;
  href: string;
}

const TONE_ORDER: Record<AlertTone, number> = { danger: 0, warning: 1, info: 2, done: 3 };
const latest = (dates: readonly string[]) =>
  dates.reduce<string | null>((max, date) => (max === null || date > max ? date : max), null);

/** Las tarjetas de un torneo: primero lo urgente, y dentro de cada tono, por partido. */
export function tournamentCards({
  tournament,
  entries,
  matches,
  needingAdmin,
  calls,
  chatReports,
  replays,
}: TournamentAlerts): AlertCard[] {
  const base = `/admin/tournaments/${tournament.slug}`;
  const numbers = numberMatches(matches);
  const names = new Map(entries.map((entry) => [entry.id, entry.name]));
  const nameOf = (id: string | null) => (id ? (names.get(id) ?? "?") : null);
  const byId = new Map(matches.map((match) => [match.id, match]));
  const teamsOf = (matchId: string) => {
    const match = byId.get(matchId);
    const a = nameOf(match?.teamAId ?? null);
    const b = nameOf(match?.teamBId ?? null);
    return a && b ? ([a, b] as const) : null;
  };
  const empty = { subject: null, reason: null, count: 0, since: null, message: null };

  const matchCards = needingAdmin.map(({ match, reason }): AlertCard => ({
    ...empty,
    kind: reason.kind,
    tone: "danger",
    matchNumber: numbers.get(match.id) ?? null,
    teams: teamsOf(match.id),
    subject:
      reason.kind === "missing"
        ? nameOf(reason.slot === "a" ? match.teamAId : match.teamBId)
        : null,
    since: reason.kind === "disputed" ? null : match.startsAt,
    href: `${base}#partido-${match.id}`,
  }));
  const callCards = calls.map(
    ({ matchId, entryId, reason, message, createdAt, takenAt }): AlertCard => ({
      ...empty,
      kind: takenAt ? "call_taken" : "call",
      tone: takenAt ? "done" : "danger",
      matchNumber: numbers.get(matchId) ?? null,
      teams: teamsOf(matchId),
      subject: nameOf(entryId),
      reason,
      since: createdAt,
      message: message || null,
      href: `${base}#partido-${matchId}`,
    }),
  );
  const chatCards: AlertCard[] =
    chatReports.length > 0
      ? [
          {
            ...empty,
            kind: "chat",
            tone: "warning",
            matchNumber: null,
            teams: null,
            count: chatReports.length,
            since: latest(chatReports.map(({ sentAt }) => sentAt)),
            href: `${base}#moderacion`,
          },
        ]
      : [];

  const replayCards = [...Map.groupBy(replays, ({ onAirMatchId }) => onAirMatchId)].map(
    ([matchId, [first, ...rest]]): AlertCard => ({
      ...empty,
      kind: "replays",
      tone: "info",
      matchNumber: matchId ? (numbers.get(matchId) ?? null) : null,
      teams: matchId ? teamsOf(matchId) : null,
      count: rest.length + 1,
      since: first!.receivedAt,
      href: gameHref(replaysPath(tournament.slug), null, first!.id),
    }),
  );

  return [...matchCards, ...callCards, ...chatCards, ...replayCards]
    .map((card, index) => ({ card, index }))
    .toSorted(
      (x, y) =>
        TONE_ORDER[x.card.tone] - TONE_ORDER[y.card.tone] ||
        (x.card.matchNumber ?? Infinity) - (y.card.matchNumber ?? Infinity) ||
        x.index - y.index,
    )
    .map(({ card }) => card);
}

export type TimeAgo = { unit: "now" } | { unit: "minutes" | "hours" | "days"; count: number };

/** Cuánto hace de algo, redondeado hacia abajo a la unidad que se lee mejor. */
export function timeAgo(iso: string, now: Date): TimeAgo {
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return { unit: "now" };
  if (minutes < 60) return { unit: "minutes", count: minutes };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { unit: "hours", count: hours };
  return { unit: "days", count: Math.floor(hours / 24) };
}
