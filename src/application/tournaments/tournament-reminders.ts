import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  dueReminders,
  MAX_REMINDERS_PER_SEND,
  type DueReminder,
  type ReminderEmail,
  type ReminderLocale,
  type ReminderLog,
  type ReminderKind,
  type ReminderMailer,
  type ReminderPreferences,
  type ReminderRecipient,
} from "@/domain/tournaments/tournament-reminder";
import type { Tournament } from "@/domain/tournaments/tournament";

export interface TournamentReminderDeps {
  repository: Pick<TournamentAdminRepository, "listEntries">;
  log: ReminderLog;
  mailer: ReminderMailer;
}

export interface ReminderOutcome {
  sent: number;
  failed: number;
}

type SendDeps = Omit<TournamentReminderDeps, "repository">;

async function sendReminder(
  deps: SendDeps,
  tournament: Tournament,
  { kind, entryIds }: DueReminder,
): Promise<ReminderOutcome> {
  const recipients = await deps.log.recipients(tournament.id, entryIds, kind);
  const outcome: ReminderOutcome = { sent: 0, failed: 0 };
  for (let start = 0; start < recipients.length; start += MAX_REMINDERS_PER_SEND) {
    const chunk = recipients.slice(start, start + MAX_REMINDERS_PER_SEND);
    const result = await sendChunk(deps, tournament, kind, chunk);
    outcome.sent += result.sent;
    outcome.failed += result.failed;
  }
  return outcome;
}

async function sendChunk(
  { log, mailer }: SendDeps,
  tournament: Tournament,
  kind: ReminderKind,
  recipients: readonly ReminderRecipient[],
): Promise<ReminderOutcome> {
  const claimed: ReminderRecipient[] = [];
  for (const recipient of recipients) {
    if (await log.claim(tournament.id, recipient.userId, kind)) claimed.push(recipient);
  }
  if (claimed.length === 0) return { sent: 0, failed: 0 };

  const emails: ReminderEmail[] = claimed.map(({ email, locale }) => ({
    to: email,
    locale,
    kind,
    tournament,
  }));
  try {
    await mailer.sendAll(emails);
    return { sent: claimed.length, failed: 0 };
  } catch {
    // Se intenta otra vez en la pasada siguiente
    await Promise.all(claimed.map(({ userId }) => log.release(tournament.id, userId, kind)));
    return { sent: 0, failed: claimed.length };
  }
}

/**
 * Manda por correo los recordatorios que tocan a quien los ha activado. Cada persona recibe cada
 * recordatorio una sola vez, así que se puede llamar en cada pasada de la tarea programada.
 */
export async function sendTournamentReminders(
  { repository, ...deps }: TournamentReminderDeps,
  tournament: Tournament,
  now: Date,
): Promise<ReminderOutcome> {
  if (tournament.status !== "registration" && tournament.status !== "check_in") {
    return { sent: 0, failed: 0 };
  }
  const entries = await repository.listEntries(tournament);
  const outcome: ReminderOutcome = { sent: 0, failed: 0 };
  for (const reminder of dueReminders(tournament, entries, now)) {
    const result = await sendReminder(deps, tournament, reminder);
    outcome.sent += result.sent;
    outcome.failed += result.failed;
  }
  return outcome;
}

export const getReminderPreference = (preferences: ReminderPreferences) => preferences.get();

/** Activa los recordatorios en el idioma dado, o los desactiva con null. */
export const setReminderPreference = (
  preferences: ReminderPreferences,
  locale: ReminderLocale | null,
) => preferences.set(locale);
