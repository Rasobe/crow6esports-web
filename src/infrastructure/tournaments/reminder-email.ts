import type {
  ReminderEmail,
  ReminderKind,
  ReminderLocale,
  ReminderMatch,
} from "@/domain/tournaments/tournament-reminder";
import { READY_WINDOW_MINUTES } from "@/domain/tournaments/match-check-in";
import { escapeHtml } from "@/infrastructure/tryouts/html";

interface ReminderTexts {
  subject: (name: string) => string;
  heading: string;
  /** `teams` solo llega en el aviso del segundo día: "Crow 6 vs Nova". */
  body: (name: string, date: string, teams: string) => string;
  action: string;
}

interface LocaleTexts {
  kinds: Record<ReminderKind, ReminderTexts>;
  /** El rival que aún no se sabe. */
  pending: string;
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
      second_day: {
        subject: (name) => `Sigues en ${name}: hora de tu próximo partido`,
        heading: "Sigues en el torneo",
        body: (name, date, teams) =>
          `Tu próximo partido de ${name} es ${teams}, el ${date}. Entra en la página del partido y pulsa «Estamos listos»: puedes hacerlo desde ${READY_WINDOW_MINUTES} minutos antes.`,
        action: "Ver el partido",
      },
    },
    pending: "por decidir",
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
      second_day: {
        subject: (name) => `You're still in ${name}: your next match time`,
        heading: "You're still in the tournament",
        body: (name, date, teams) =>
          `Your next match in ${name} is ${teams}, on ${date}. Open the match page and press “We're ready”: you can do it from ${READY_WINDOW_MINUTES} minutes before.`,
        action: "View the match",
      },
    },
    pending: "to be decided",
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

/** El partido de un torneo privado se abre desde "Mis torneos": su enlace lleva un código. */
function actionPath(tournament: ReminderEmail["tournament"], match?: ReminderMatch): string {
  const tournamentPath = `/tournaments/${encodeURIComponent(tournament.slug)}`;
  if (!match) return tournamentPath;
  return tournament.isPrivate ? "/account/tournaments" : `${tournamentPath}/m/${match.number}`;
}

export interface BuiltReminderEmail {
  subject: string;
  html: string;
  text: string;
}

/** El asunto, el HTML y el texto plano de un recordatorio. Todo lo del usuario va escapado. */
export function buildReminderEmail(
  { locale, kind, tournament, match }: ReminderEmail,
  siteUrl: string,
): BuiltReminderEmail {
  const texts = TEXTS[locale];
  const copy = texts.kinds[kind];
  const name = singleLine(tournament.name);
  const date = formatDate(locale, match?.startsAt ?? tournament.startsAt);
  const teams = match
    ? match.teams.map((team) => singleLine(team ?? texts.pending)).join(" vs ")
    : "";
  const actionUrl = `${siteUrl}/${locale}${actionPath(tournament, match)}`;
  const accountUrl = `${siteUrl}/${locale}/account#reminders`;
  const body = copy.body(name, date, teams);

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
              <a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:12px 22px;background:#f5b800;color:#0a0a0a;font-weight:700;text-decoration:none;">${escapeHtml(copy.action)}</a>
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
    `${copy.action}: ${actionUrl}`,
    "",
    texts.why,
    `${texts.turnOff}: ${accountUrl}`,
  ].join("\n");

  return { subject: copy.subject(name), html, text };
}
