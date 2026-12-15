import { isPublicId } from "@/domain/players/public-player";
import { isTeamId } from "@/domain/teams/team";
import {
  careerSummary,
  tournamentStandings,
  type CareerSummary,
  type EntryRecord,
} from "@/domain/tournaments/standings";
import type {
  PlayedTournament,
  TeamTournament,
  TournamentDirectory,
} from "@/domain/tournaments/tournament.repository";

/** Un torneo del historial con cómo le fue; `record` es null si no se pudo leer. */
export type WithRecord<T> = T & { record: EntryRecord | null };

export interface TournamentHistory<T> {
  items: WithRecord<T>[];
  summary: CareerSummary;
}

type Item = { slug: string; entryId: string };

/** Lee los partidos de cada torneo. Uno que falle se queda sin balance, no tumba el historial. */
async function withRecords<T extends Item>(
  directory: TournamentDirectory,
  items: readonly T[],
): Promise<TournamentHistory<T>> {
  const withRecord = await Promise.all(
    items.map(async (item): Promise<WithRecord<T>> => {
      try {
        const matches = await directory.listMatches(item.slug);
        // El puesto se cuenta contra todos los que han jugado
        const ids = new Set(
          matches.flatMap((match) => [match.teamAId, match.teamBId]).filter((id) => id !== null),
        );
        ids.add(item.entryId);
        const record = tournamentStandings(matches, [...ids]).find(
          (entry) => entry.entryId === item.entryId,
        );
        return { ...item, record: record ?? null };
      } catch (error) {
        console.error(`The record of ${item.slug} could not be read`, error);
        return { ...item, record: null };
      }
    }),
  );
  const records = withRecord.flatMap((item) => (item.record ? [item.record] : []));
  return { items: withRecord, summary: careerSummary(records) };
}

const EMPTY = { items: [], summary: careerSummary([]) };

export const getPlayerTournamentHistory = async (
  directory: TournamentDirectory,
  publicId: string,
): Promise<TournamentHistory<PlayedTournament>> =>
  isPublicId(publicId) ? withRecords(directory, await directory.listForPlayer(publicId)) : EMPTY;

export const getTeamTournamentHistory = async (
  directory: TournamentDirectory,
  teamId: string,
): Promise<TournamentHistory<TeamTournament>> =>
  isTeamId(teamId) ? withRecords(directory, await directory.listForTeam(teamId)) : EMPTY;
