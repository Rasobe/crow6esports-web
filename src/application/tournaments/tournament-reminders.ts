import type { TournamentEntry } from "@/domain/tournaments/entry";
import { numberMatches } from "@/domain/tournaments/match-number";
import { isSecondDayNoticeOpen } from "@/domain/tournaments/second-day";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  dueReminders,
  MAX_REMINDERS_PER_SEND,
  type DueReminder,
  type ReminderEmail,
  type ReminderLocale,
  type ReminderLog,
  type ReminderKind,
  type ReminderMatch,
  type ReminderMailer,
  type ReminderPreferences,
  type ReminderRecipient,
} from "@/domain/tournaments/tournament-reminder";
import type { Tournament } from "@/domain/tournaments/tournament";

export interface TournamentReminderDeps {
  repository: Pick<TournamentAdminRepository, "listEntries" | "listMatches">;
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
  match?: ReminderMatch,
): Promise<ReminderOutcome> {
  const recipients = await deps.log.recipients(tournament.id, entryIds, kind);
  const outcome: ReminderOutcome = { sent: 0, failed: 0 };
  for (let start = 0; start < recipients.length; start += MAX_REMINDERS_PER_SEND) {
    const chunk = recipients.slice(start, start + MAX_REMINDERS_PER_SEND);
    const result = await sendChunk(deps, tournament, { kind, match }, chunk);
    outcome.sent += result.sent;
    outcome.failed += result.failed;
  }
  return outcome;
}

async function sendChunk(
  { log, mailer }: SendDeps,
  tournament: Tournament,
  { kind, match }: { kind: ReminderKind; match?: ReminderMatch },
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
    ...(match && { match }),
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

function toReminderMatch(
  match: TournamentMatch,
  matches: readonly TournamentMatch[],
  entries: readonly Pick<TournamentEntry, "id" | "name">[],
): ReminderMatch {
  const nameOf = (id: string | null) => entries.find((entry) => entry.id === id)?.name ?? null;
  return {
    number: numberMatches(matches).get(match.id)!,
    startsAt: match.startsAt!,
    teams: [nameOf(match.teamAId), nameOf(match.teamBId)],
  };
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
  const isUpcoming = tournament.status === "registration" || tournament.status === "check_in";
  const isSecondDay = isSecondDayNoticeOpen(tournament, now);
  if (!isUpcoming && !isSecondDay) return { sent: 0, failed: 0 };
  const entries = await repository.listEntries(tournament);
  const matches = isSecondDay ? await repository.listMatches(tournament.id) : [];
  const outcome: ReminderOutcome = { sent: 0, failed: 0 };
  for (const reminder of dueReminders(tournament, entries, matches, now)) {
    const match = reminder.match && toReminderMatch(reminder.match, matches, entries);
    const result = await sendReminder(deps, tournament, reminder, match);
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
