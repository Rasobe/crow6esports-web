import type { PublicAnnouncement } from "@/domain/announcements/public-announcement";
import type { TournamentFormat } from "@/domain/tournaments/tournament";
import { escapeMarkdown } from "@/infrastructure/tournaments/staff-messages";

const FORMAT_LABELS: Record<TournamentFormat, string> = {
  single_elim: "Eliminación simple",
  double_elim: "Doble eliminación",
  swiss: "Suizo + playoffs",
};

const MEDALS = ["🥇", "🥈", "🥉"];

const DATE = new Intl.DateTimeFormat("es", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
  timeZoneName: "short",
});

/**
 * El texto de cada anuncio del canal público, en español. El enlace va sin `<>` para que Discord
 * enseñe la vista previa de la página (la imagen del podio o la portada de la noticia).
 */
export function publicAnnouncementMessage(
  announcement: PublicAnnouncement,
  siteUrl: string,
): string {
  switch (announcement.kind) {
    case "registration_open": {
      const { tournament } = announcement;
      return [
        `🏆 **Inscripciones abiertas: ${escapeMarkdown(tournament.name)}**`,
        `${tournament.mode} · ${FORMAT_LABELS[tournament.format]} · ${DATE.format(new Date(tournament.startsAt))}`,
        ...(tournament.secondDayStartsAt
          ? [`Fase final: ${DATE.format(new Date(tournament.secondDayStartsAt))}`]
          : []),
        ...(tournament.registrationClosesAt
          ? [`Inscripción hasta: ${DATE.format(new Date(tournament.registrationClosesAt))}`]
          : []),
        `Apúntate aquí: ${siteUrl}/es/tournaments/${tournament.slug}`,
      ].join("\n");
    }
    case "podium": {
      const { tournament, podium } = announcement;
      return [
        `🏁 **${escapeMarkdown(tournament.name)}** ya tiene campeón`,
        ...podium
          .slice(0, MEDALS.length)
          .map((name, index) => `${MEDALS[index]} ${escapeMarkdown(name)}`),
        `Cuadro y resultados: ${siteUrl}/es/tournaments/${tournament.slug}`,
      ].join("\n");
    }
    case "article": {
      const { article } = announcement;
      return [
        `📰 **${escapeMarkdown(article.title)}**`,
        escapeMarkdown(article.excerpt),
        `${siteUrl}/${article.locale}/news/${article.slug}`,
      ].join("\n");
    }
    case "on_air": {
      const { tournament, number, teams, streamUrl } = announcement;
      const [a, b] = teams.map(escapeMarkdown);
      return [
        `🔴 **En directo: ${a} contra ${b}**`,
        `Serie ${number} de ${escapeMarkdown(tournament.name)}`,
        `Míralo aquí: ${streamUrl}`,
      ].join("\n");
    }
  }
}
