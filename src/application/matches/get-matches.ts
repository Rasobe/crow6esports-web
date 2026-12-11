import { buildSchedule, type MatchSchedule } from "@/domain/matches/club-match";
import type { ClubMatchRepository } from "@/domain/matches/club-match.repository";

export async function getMatchSchedule(repository: ClubMatchRepository): Promise<MatchSchedule> {
  return buildSchedule(await repository.findAll());
}
