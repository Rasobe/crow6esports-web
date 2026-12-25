import type { TournamentEntry } from "./entry";
import { secondDayReminders } from "./second-day";
import type { TournamentMatch } from "./tournament-bracket";
import type { Tournament } from "./tournament";

/** El día antes de empezar, al abrirse el check-in y, a quien sigue vivo, antes del segundo día. */
export const REMINDER_KINDS = ["day_before", "check_in_open", "second_day"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

export const REMINDER_LOCALES = ["es", "en"] as const;
export type ReminderLocale = (typeof REMINDER_LOCALES)[number];

export const isReminderLocale = (value: unknown): value is ReminderLocale =>
  REMINDER_LOCALES.includes(value as ReminderLocale);

const DAY_MS = 24 * 60 * 60 * 1000;

export interface DueReminder {
  kind: ReminderKind;
  /** Las inscripciones a cuyos jugadores toca avisar. */
  entryIds: string[];
  /** La serie que les toca, en el aviso del segundo día. */
  match?: TournamentMatch;
}

type Entry = Pick<TournamentEntry, "id" | "status" | "checkedInAt" | "disqualifiedAt">;

const isIn = (entry: Entry) => entry.status === "accepted" && !entry.disqualifiedAt;

/**
 * Los recordatorios que tocan ahora. No guarda nada: la base de datos sabe a quién se le ha
 * enviado ya cada uno, así que se puede llamar en cada pasada de la tarea programada.
 */
export function dueReminders(
  tournament: Pick<Tournament, "status" | "startsAt" | "format" | "secondDayStartsAt">,
  entries: readonly Entry[],
  matches: readonly TournamentMatch[],
  now: Date,
): DueReminder[] {
  if (tournament.status === "live") {
    return secondDayReminders(tournament, entries, matches, now).map((reminder) => ({
      kind: "second_day",
      ...reminder,
    }));
  }
  if (tournament.status !== "registration" && tournament.status !== "check_in") return [];
  const reminders: DueReminder[] = [];
  const start = new Date(tournament.startsAt).getTime();
  const players = entries.filter(isIn);

  if (now.getTime() >= start - DAY_MS && now.getTime() < start && players.length > 0) {
    reminders.push({ kind: "day_before", entryIds: players.map((entry) => entry.id) });
  }
  if (tournament.status === "check_in") {
    const waiting = players.filter((entry) => !entry.checkedInAt);
    if (waiting.length > 0) {
      reminders.push({ kind: "check_in_open", entryIds: waiting.map((entry) => entry.id) });
    }
  }
  return reminders;
}

/** Quien juega en la inscripción, ha activado los recordatorios y aún no ha recibido este. */
export interface ReminderRecipient {
  userId: string;
  email: string;
  locale: ReminderLocale;
}

/** Registro de lo enviado: evita mandar el mismo recordatorio dos veces a la misma persona. */
export interface ReminderLog {
  recipients(
    tournamentId: string,
    entryIds: string[],
    kind: ReminderKind,
  ): Promise<ReminderRecipient[]>;
  /** Se apunta antes de enviar; false si ya estaba apuntado. */
  claim(tournamentId: string, userId: string, kind: ReminderKind): Promise<boolean>;
  /** Si el envío falla, se borra para intentarlo en la pasada siguiente. */
  release(tournamentId: string, userId: string, kind: ReminderKind): Promise<void>;
}

/** La serie de la que habla un correo. */
export interface ReminderMatch {
  number: number;
  startsAt: string;
  /** Null si el equipo aún no se sabe. */
  teams: [string | null, string | null];
}

export interface ReminderEmail {
  to: string;
  locale: ReminderLocale;
  kind: ReminderKind;
  tournament: Pick<Tournament, "name" | "slug" | "startsAt" | "mode" | "isPrivate">;
  /** Solo en el aviso del segundo día. */
  match?: ReminderMatch;
}

/** Lo más que se manda de una vez (el límite de un envío en lote de Resend). */
export const MAX_REMINDERS_PER_SEND = 100;

export interface ReminderMailer {
  /** Como mucho MAX_REMINDERS_PER_SEND, en un solo envío: si falla, no ha salido ninguno. */
  sendAll(emails: readonly ReminderEmail[]): Promise<void>;
}

/** La preferencia de la cuenta del jugador que ha entrado, con su sesión. */
export interface ReminderPreferences {
  /** Null si no quiere recordatorios. */
  get(): Promise<ReminderLocale | null>;
  set(locale: ReminderLocale | null): Promise<void>;
}
