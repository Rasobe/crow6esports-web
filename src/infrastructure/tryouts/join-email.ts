import type {
  CreatorPlatform,
  GameRoster,
  JoinApplication,
  JoinPath,
  JoinStaffRole,
} from "@/domain/tryouts/join-request";
import { escapeHtml } from "./html";

export const JOIN_PATH_LABELS: Record<JoinPath, string> = {
  staff: "Staff",
  creator: "Creador de contenido",
  game: "Nuevo juego",
};

const STAFF_ROLE_LABELS: Record<JoinStaffRole, string> = {
  coach: "Coach",
  analyst: "Analista",
  tournaments: "Organización de torneos",
  moderation: "Moderación y comunidad",
  design: "Diseño gráfico",
  video: "Edición de vídeo",
  social: "Redes sociales",
  other: "Otro",
};

const PLATFORM_LABELS: Record<CreatorPlatform, string> = {
  twitch: "Twitch",
  youtube: "YouTube",
  tiktok: "TikTok",
  kick: "Kick",
  instagram: "Instagram",
  x: "X",
  other: "Otra",
};

const ROSTER_LABELS: Record<GameRoster, string> = {
  solo: "Viene solo",
  team: "Trae un equipo",
};

const row = (label: string, value: string) => `
  <tr>
    <td style="padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
      <p style="margin:0;font-size:11px;font-weight:700;color:rgba(255,255,255,0.45);">${escapeHtml(label)}</p>
      <p style="margin:3px 0 0;font-size:14px;line-height:1.5;color:#ffffff;white-space:pre-wrap;">${escapeHtml(value)}</p>
    </td>
  </tr>`;

function pathRows(application: JoinApplication): string {
  switch (application.path) {
    case "staff":
      return row("Rol", STAFF_ROLE_LABELS[application.staffRole]);
    case "creator":
      return row(
        "Plataformas",
        application.platforms.map((platform) => PLATFORM_LABELS[platform]).join(", "),
      );
    case "game":
      return row("Juego", application.game) + row("Equipo", ROSTER_LABELS[application.gameRoster]);
  }
}

const toSingleLine = (value: string) => value.replace(/[\r\n\u2028\u2029]+/g, " ").trim();

/** El asunto y el HTML del aviso al club de una solicitud nueva. Todo lo del usuario va escapado. */
export function buildJoinEmail(application: JoinApplication): { subject: string; html: string } {
  const label = JOIN_PATH_LABELS[application.path];
  const rows = [
    row("Discord", application.discord),
    row("Fecha de nacimiento", application.birthDate),
    row("País o región", application.country),
    pathRows(application),
    application.links ? row("Enlaces", application.links) : "",
    application.availability ? row("Disponibilidad", application.availability) : "",
    row("Experiencia", application.experience),
    row("Qué quiere aportar", application.motivation),
  ].join("");

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Nueva solicitud: ${escapeHtml(label)}</title>
</head>
<body style="margin:0;padding:0;background:#0a0a0a;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0a;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#141414;border-top:3px solid #f5b800;">
          <tr>
            <td style="padding:28px 36px 8px;">
              <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#f5b800;">Únete a Crow 6</p>
              <h1 style="margin:0;font-size:24px;color:#ffffff;">Nueva solicitud: ${escapeHtml(label)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 36px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0">${rows}</table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject: `${label}: ${toSingleLine(application.discord)}`, html };
}
