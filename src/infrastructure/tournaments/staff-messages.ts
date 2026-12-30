import type { TournamentMatchPage } from "@/application/tournaments/tournaments";
import type { EscalationReason } from "@/domain/tournaments/match-escalation";
import type { CallReason } from "@/domain/tournaments/admin-call";
import type { ChatReport } from "@/domain/tournaments/match-chat";

/** Lo que lee el staff, en el panel y en Discord. */
export const CALL_REASON_LABELS: Record<CallReason, string> = {
  rival_missing: "El rival no aparece",
  disconnect: "Desconexión o problema técnico",
  dispute: "Resultado en disputa",
  other: "Otro motivo",
};

const ESCALATION_TEXT: Record<EscalationReason, string> = {
  conflict: "Se ha acabado el plazo y los resultados siguen sin coincidir.",
  no_show: "Ha acabado la cortesía y no ha hecho el check-in ningún equipo a tiempo.",
};

type Page = Pick<TournamentMatchPage, "tournament" | "match" | "number" | "entries">;

/** Nombres y mensajes los escriben los jugadores: sin escapar podrían colar enlaces disfrazados. */
export const escapeMarkdown = (text: string) => text.replace(/[\\`*_~|<>()[\]#@:]/g, "\\$&");

const nameOf = ({ entries }: Page, id: string | null) =>
  escapeMarkdown(entries.find((entry) => entry.id === id)?.name ?? "?");

const matchLine = (page: Page) =>
  `${escapeMarkdown(page.tournament.name)} · Partido ${page.number}: ${nameOf(page, page.match.teamAId)} vs ${nameOf(page, page.match.teamBId)}`;

const panelLink = ({ tournament, match }: Page, origin: string) =>
  `<${origin}/admin/tournaments/${tournament.slug}#partido-${match.id}>`;

export const callMessage = (
  page: Page,
  { entryId, reason, message }: { entryId: string; reason: CallReason; message: string },
  origin: string,
): string =>
  [
    `🆘 **${nameOf(page, entryId)} llama a un admin**`,
    matchLine(page),
    `${CALL_REASON_LABELS[reason]}${message ? `: ${escapeMarkdown(message)}` : ""}`,
    panelLink(page, origin),
  ].join("\n");

/** `<t:…:t>`: Discord enseña la hora en la zona de cada uno. */
export const conflictMessage = (page: Page, until: Date, origin: string): string =>
  [
    "⚠️ **Los resultados no coinciden**",
    matchLine(page),
    `Los equipos tienen hasta las <t:${Math.floor(until.getTime() / 1000)}:t> para corregirlo o adjuntar captura. Si sigue abierto, decide un admin.`,
    panelLink(page, origin),
  ].join("\n");

export const disputeMessage = (page: Page, origin: string): string =>
  [
    "🆘 **Hay que decidir un resultado**",
    matchLine(page),
    "Los dos equipos mantienen el suyo.",
    panelLink(page, origin),
  ].join("\n");

/** Las que no cuadran solas: se revisan en la mesa de realización. */
export const replayReviewMessage = (page: Page, count: number, origin: string): string =>
  [
    `📼 **Hay ${count} ${count === 1 ? "repetición" : "repeticiones"} por revisar**`,
    matchLine(page),
    `<${origin}/admin/tournaments/${page.tournament.slug}/live>`,
  ].join("\n");

/** Se ha pasado un plazo y la web no puede decidir sola. */
export const escalationMessage = (page: Page, reason: EscalationReason, origin: string): string =>
  [
    "🆘 **Un partido necesita a un admin**",
    matchLine(page),
    ESCALATION_TEXT[reason],
    panelLink(page, origin),
  ].join("\n");

/** El texto del mensaje no va a Discord: se lee en el panel, donde se puede ocultar. */
export const chatReportMessage = (
  report: Pick<ChatReport, "tournamentName" | "tournamentSlug" | "matchId" | "author">,
  origin: string,
): string =>
  [
    "🚩 **Mensaje reportado en el chat**",
    `${escapeMarkdown(report.tournamentName)} · De ${escapeMarkdown(report.author)}`,
    `<${origin}/admin/tournaments/${report.tournamentSlug}#moderacion>`,
  ].join("\n");
