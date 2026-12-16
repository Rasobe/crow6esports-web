import { ANNOUNCEMENT_MAX, type AnnouncementRepository } from "@/domain/tournaments/announcement";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { NotificationOutbox } from "@/domain/players/notification";
import type { NotificationLinks } from "./tournament-notifications";

/** Los que se enseñan en la página del torneo. */
export const ANNOUNCEMENTS_SHOWN = 3;

export interface AnnouncementDeps {
  announcements: AnnouncementRepository;
  outbox: NotificationOutbox;
  links: NotificationLinks;
}

/** Como en el registro de decisiones: null si no ha cambiado nada. */
export type AnnouncementResult =
  | { ok: true; matchId: null; summary: string | null }
  | { ok: false; error: "invalid" | "announcement_not_found" | "no_participants" };

const keyOf = (tournament: Pick<Tournament, "id">, id: number) =>
  `${tournament.id}:announcement:${id}`;

const excerpt = (body: string) => (body.length > 80 ? `${body.slice(0, 79)}…` : body);

/** Lo reciben todos los equipos aceptados que no se han retirado ni descalificado. */
const audienceOf = (
  entries: readonly Pick<TournamentEntry, "id" | "status" | "disqualifiedAt">[],
) =>
  entries
    .filter((entry) => entry.status === "accepted" && !entry.disqualifiedAt)
    .map((entry) => entry.id);

export async function publishAnnouncement(
  { announcements, outbox, links }: AnnouncementDeps,
  {
    tournament,
    entries,
  }: {
    tournament: Tournament;
    entries: readonly Pick<TournamentEntry, "id" | "status" | "disqualifiedAt">[];
  },
  { body: rawBody, adminEmail }: { body: string; adminEmail: string },
): Promise<AnnouncementResult> {
  const body = rawBody.trim();
  if (!body || body.length > ANNOUNCEMENT_MAX) return { ok: false, error: "invalid" };
  const entryIds = audienceOf(entries);
  if (entryIds.length === 0) return { ok: false, error: "no_participants" };
  const announcement = await announcements.add(tournament.id, body, adminEmail);
  // El anuncio ya está en la página: si falla la campana, no se deshace
  await outbox
    .deliver(tournament.id, [
      {
        key: keyOf(tournament, announcement.id),
        kind: "announcement",
        entryIds,
        data: { tournament: tournament.name, message: body },
        linkPath: tournament.isPrivate ? links.myTournaments : links.tournament(tournament.slug),
      },
    ])
    .catch((error: unknown) => console.error("The announcement could not reach the bell", error));
  return { ok: true, matchId: null, summary: `Publica un anuncio: ${excerpt(body)}` };
}

/** Lo quita de la página y de la campana de quien aún lo tenga. */
export async function removeAnnouncement(
  { announcements, outbox }: Pick<AnnouncementDeps, "announcements" | "outbox">,
  tournament: Pick<Tournament, "id">,
  id: number,
): Promise<AnnouncementResult> {
  const removed = await announcements.remove(tournament.id, id);
  if (!removed) return { ok: false, error: "announcement_not_found" };
  await outbox.withdraw(keyOf(tournament, id));
  return { ok: true, matchId: null, summary: `Borra un anuncio: ${excerpt(removed.body)}` };
}
