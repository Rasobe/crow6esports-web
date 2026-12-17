export const ANNOUNCEMENT_MAX = 500;

/** Lo que el staff dice a todos los participantes de un torneo. */
export interface Announcement {
  id: number;
  body: string;
  createdBy: string;
  createdAt: string;
}

export interface AnnouncementRepository {
  /** Los últimos, primero el más reciente. */
  list(tournamentId: string, limit: number): Promise<Announcement[]>;
  add(tournamentId: string, body: string, createdBy: string): Promise<Announcement>;
  /** Null si no existe o no es de ese torneo. */
  remove(tournamentId: string, id: number): Promise<Announcement | null>;
}
