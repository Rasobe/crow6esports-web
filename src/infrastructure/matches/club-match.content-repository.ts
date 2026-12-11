import { getCollection } from "astro:content";
import type { ClubMatch } from "@/domain/matches/club-match";
import type { ClubMatchRepository } from "@/domain/matches/club-match.repository";
import { madridLocalToIso } from "@/infrastructure/pickem/madrid-time";

const optional = (value: string | null | undefined) => value || undefined;

async function loadMatches(): Promise<ClubMatch[]> {
  const entries = await getCollection("matches");
  return entries.flatMap(({ id, data }) => {
    // Keystatic guarda la hora sin zona: es la hora de Madrid con la que se escribió
    const iso = madridLocalToIso(data.startsAt.slice(0, 16));
    if (!iso) return [];
    const played = data.scoreCrow != null && data.scoreOpponent != null;
    return [
      {
        slug: id,
        opponent: data.opponent,
        competition: data.competition,
        startsAt: new Date(iso),
        bestOf: data.bestOf,
        score: played ? { crow: data.scoreCrow!, opponent: data.scoreOpponent! } : null,
        lineup: data.lineup,
        streamUrl: optional(data.streamUrl),
        vodUrl: optional(data.vodUrl),
        liquipediaUrl: optional(data.liquipediaUrl),
      },
    ];
  });
}

export function createContentClubMatchRepository(): ClubMatchRepository {
  return { findAll: loadMatches };
}
