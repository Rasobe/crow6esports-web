import { ROUTES } from "@config/routes";
import type { NoticeContext } from "@/application/tournaments/player-notices";
import { seriesScore } from "@/domain/tournaments/match-report";
import { READY_WINDOW_MINUTES } from "@/domain/tournaments/match-check-in";
import type { PlayerNotice } from "@/domain/tournaments/player-notice";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { escapeMarkdown } from "./staff-messages";

/** `<t:…:t>`: Discord enseña la hora en la zona de cada uno. */
const time = (iso: string | Date, style: "t" | "R" = "t") =>
  `<t:${Math.floor(new Date(iso).getTime() / 1000)}:${style}>`;

const nameOf = ({ entries }: NoticeContext, id: string | null) =>
  escapeMarkdown(entries.find((entry) => entry.id === id)?.name ?? "?");

/**
 * Enlace al partido. El de un torneo privado lleva su código secreto y el canal lo ve todo el
 * mundo: se manda a "Mis torneos", que solo enseña los suyos a cada jugador.
 */
function matchLink(context: NoticeContext, match: TournamentMatch, origin: string): string {
  const { tournament, numbers } = context;
  if (tournament.isPrivate) return `<${origin}/es/account/tournaments>`;
  return `<${origin}/es${ROUTES.tournaments}/${tournament.slug}/m/${numbers.get(match.id)}>`;
}

const header = (context: NoticeContext, match: TournamentMatch) =>
  `${escapeMarkdown(context.tournament.name)} · Partido ${context.numbers.get(match.id)}: ${nameOf(context, match.teamAId)} vs ${nameOf(context, match.teamBId)}`;

/** Lo que leen los jugadores en el canal de torneos. */
export function playerMessage(notice: PlayerNotice, context: NoticeContext, origin: string) {
  const { tournament } = context;
  switch (notice.kind) {
    case "check_in_open": {
      const link = tournament.isPrivate
        ? `<${origin}/es/account/tournaments>`
        : `<${origin}/es${ROUTES.tournaments}/${tournament.slug}>`;
      return [
        `✅ **Check-in abierto: ${escapeMarkdown(tournament.name)}**`,
        `Confirmad que jugáis antes de que empiece (${time(tournament.startsAt)}). Quien no lo haga se queda fuera del cuadro.`,
        link,
      ].join("\n");
    }
    case "match_ready": {
      const { match } = notice;
      const when = match.startsAt
        ? `Empieza a las ${time(match.startsAt)} (${time(match.startsAt, "R")}). Podéis decir que estáis listos ${READY_WINDOW_MINUTES} minutos antes; en la página tenéis la sala y la contraseña.`
        : "En la página tenéis la sala y la contraseña.";
      return [
        `🎮 **Tu partido está listo**`,
        header(context, match),
        when,
        matchLink(context, match, origin),
      ].join("\n");
    }
    case "result_reported": {
      const { match, report } = notice;
      const { scoreA, scoreB } = seriesScore(report.games);
      return [
        `📝 **${nameOf(context, notice.reporterId)} ha puesto el resultado**`,
        header(context, match),
        `${scoreA}-${scoreB}. Confirmadlo o poned el vuestro antes de las ${time(notice.until)}; si no, se da por bueno.`,
        matchLink(context, match, origin),
      ].join("\n");
    }
  }
}
