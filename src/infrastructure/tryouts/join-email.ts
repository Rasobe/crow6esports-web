import type {
  CreatorPlatform,
  GameRoster,
  JoinApplication,
  JoinPath,
  JoinStaffRole,
} from "@/domain/tryouts/join-request";
import { clubEmailHtml, emailRow as row, toSingleLine } from "./club-email";

const JOIN_PATH_LABELS: Record<JoinPath, string> = {
  staff: "Staff",
  creator: "Creador de contenido",
  game: "Nuevo juego",
};

const STAFF_ROLE_LABELS: Record<JoinStaffRole, string> = {
  coach: "Coach",
  analyst: "Analista",
  caster: "Casteo y realización",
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

  const html = clubEmailHtml({
    eyebrow: "Únete a Crow 6",
    title: `Nueva solicitud: ${label}`,
    rows,
  });

  return { subject: `${label}: ${toSingleLine(application.discord)}`, html };
}
