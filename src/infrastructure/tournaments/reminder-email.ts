import type {
  ReminderEmail,
  ReminderKind,
  ReminderLocale,
} from "@/domain/tournaments/tournament-reminder";
import { escapeHtml } from "@/infrastructure/tryouts/html";

interface ReminderTexts {
  subject: (name: string) => string;
  heading: string;
  body: (name: string, date: string) => string;
  action: string;
}

interface LocaleTexts {
  kinds: Record<ReminderKind, ReminderTexts>;
  why: string;
  turnOff: string;
}

const TEXTS: Record<ReminderLocale, LocaleTexts> = {
  es: {
    kinds: {
      day_before: {
        subject: (name) => `Mañana juegas ${name}`,
        heading: "Tu torneo empieza pronto",
        body: (name, date) =>
          `${name} empieza el ${date}. Cuando el staff abra el check-in tendrás que confirmarlo en la página del torneo para jugar.`,
        action: "Ver el torneo",
      },
      check_in_open: {
        subject: (name) => `Check-in abierto: ${name}`,
        heading: "Ya puedes hacer el check-in",
        body: (name, date) =>
          `El check-in de ${name} está abierto. Hazlo antes de que empiece el ${date}: sin check-in no entras en el cuadro.`,
        action: "Hacer el check-in",
      },
    },
    why: "Te llega porque activaste los recordatorios de torneos en tu cuenta de Crow 6 eSports.",
    turnOff: "Desactivar los recordatorios",
  },
  en: {
    kinds: {
      day_before: {
        subject: (name) => `${name} starts soon`,
        heading: "Your tournament starts soon",
        body: (name, date) =>
          `${name} starts on ${date}. When the staff opens check-in, confirm it on the tournament page to play.`,
        action: "View the tournament",
      },
      check_in_open: {
        subject: (name) => `Check-in is open: ${name}`,
        heading: "You can check in now",
        body: (name, date) =>
          `Check-in for ${name} is open. Check in before it starts on ${date}: without it you won't be in the bracket.`,
        action: "Check in",
      },
    },
    why: "You get this because you turned on tournament reminders in your Crow 6 eSports account.",
    turnOff: "Turn off reminders",
  },
};

const formatDate = (locale: ReminderLocale, iso: string) =>
  new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Madrid",
    timeZoneName: "short",
  }).format(new Date(iso));

const singleLine = (value: string) => value.replace(/[\r\n\u2028\u2029]+/g, " ").trim();

export interface BuiltReminderEmail {
  subject: string;
  html: string;
  text: string;
}

/** El asunto, el HTML y el texto plano de un recordatorio. Todo lo del usuario va escapado. */
export function buildReminderEmail(
  { locale, kind, tournament }: ReminderEmail,
  siteUrl: string,
): BuiltReminderEmail {
  const texts = TEXTS[locale];
  const copy = texts.kinds[kind];
  const name = singleLine(tournament.name);
  const date = formatDate(locale, tournament.startsAt);
  const tournamentUrl = `${siteUrl}/${locale}/tournaments/${encodeURIComponent(tournament.slug)}`;
  const accountUrl = `${siteUrl}/${locale}/account#reminders`;
  const body = copy.body(name, date);

  const html = `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(copy.subject(name))}</title>
</head>
<body style="margin:0;padding:0;background:#0a0a0a;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0a;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#141414;border-top:3px solid #f5b800;">
          <tr>
            <td style="padding:32px 36px;">
              <p style="margin:0 0 8px;font-size:12px;font-weight:700;color:#f5b800;">Crow 6 eSports</p>
              <h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;color:#ffffff;">${escapeHtml(copy.heading)}</h1>
              <p style="margin:0 0 24px;font-size:16px;line-height:1.5;color:#d4d4d4;">${escapeHtml(body)}</p>
              <a href="${escapeHtml(tournamentUrl)}" style="display:inline-block;padding:12px 22px;background:#f5b800;color:#0a0a0a;font-weight:700;text-decoration:none;">${escapeHtml(copy.action)}</a>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 36px;border-top:1px solid #262626;">
              <p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#8a8a8a;">${escapeHtml(texts.why)}</p>
              <a href="${escapeHtml(accountUrl)}" style="font-size:12px;color:#f5b800;">${escapeHtml(texts.turnOff)}</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    copy.heading,
    "",
    body,
    "",
    `${copy.action}: ${tournamentUrl}`,
    "",
    texts.why,
    `${texts.turnOff}: ${accountUrl}`,
  ].join("\n");

  return { subject: copy.subject(name), html, text };
}
