import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { pickFeaturedEvent } from "./live-bracket";

export interface FreeModeTeam {
  seed: number;
  name: string;
  region: string;
}

export interface FreeModeField {
  event: Pick<PickemEvent, "slug" | "name">;
  /** Ordenados por seed: el modo libre identifica a cada equipo por su seed. */
  teams: FreeModeTeam[];
}

const toFreeTeam = ({ seed, name, region }: PickemTeam): FreeModeTeam => ({ seed, name, region });

/** Los equipos con los que jugar al modo libre: los del evento indicado o del destacado. */
export async function getFreeModeField(
  repository: PickemRepository,
  slug?: string,
): Promise<FreeModeField | null> {
  const event = slug
    ? await repository.getEventBySlug(slug)
    : pickFeaturedEvent(await repository.listEvents());
  if (!event || event.status === "draft") return null;

  const teams = await repository.listTeams(event.id);
  if (teams.length < 4) return null;
  return {
    event: { slug: event.slug, name: event.name },
    teams: [...teams].sort((a, b) => a.seed - b.seed).map(toFreeTeam),
  };
}
