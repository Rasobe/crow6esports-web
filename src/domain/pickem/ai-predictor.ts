import type { EventFormat, PickemTeam } from "./pickem-event";
import type { BestOf, BracketSide, SeriesSlot } from "./pickem-series";
import type { GroupZone } from "./pickem-stage";

/** De dónde sale el equipo de un hueco todavía vacío: el ganador o el perdedor de otra serie. */
export interface SlotSource {
  seriesId: string;
  outcome: "winner" | "loser";
}

export interface PredictionSeries {
  id: string;
  side: BracketSide;
  round: number;
  bestOf: BestOf;
  /** Equipo ya clasificado o la serie de la que saldrá. */
  slots: Record<SeriesSlot, { teamId: string } | SlotSource>;
}

/** Una serie ya jugada: contexto de cómo va el torneo cuando se actualiza la predicción. */
export interface PlayedSeries {
  side: BracketSide;
  round: number;
  teamAId: string;
  teamBId: string;
  scoreA: number;
  scoreB: number;
}

export interface PredictionRequest {
  eventName: string;
  format: EventFormat;
  teams: readonly Pick<PickemTeam, "id" | "name" | "region" | "seed" | "players">[];
  /** En orden de juego: cada serie solo depende de las anteriores. */
  series: readonly PredictionSeries[];
  /** Con el torneo en marcha: lo ya jugado. Solo se piden las series abiertas. */
  results?: readonly PlayedSeries[];
}

/** Lo que devuelve el modelo por serie, antes de validarlo contra el cuadro. */
export interface RawAiPick {
  seriesId: string;
  winnerId: string;
  winnerMaps: number;
  loserMaps: number;
  confidence: number;
  reasonEs: string;
  reasonEn: string;
}

export interface GroupPredictionRequest {
  eventName: string;
  /** Qué se juega cada posición: pasar directo, ir a playoffs o quedar fuera. */
  zones: readonly GroupZone[];
  teams: readonly Pick<PickemTeam, "id" | "name" | "region" | "seed" | "players">[];
  groups: readonly { id: string; name: string; teamIds: readonly string[] }[];
}

/** Lo que devuelve el modelo por grupo, antes de comprobar que el orden tiene sus equipos. */
export interface RawAiGroupPick {
  groupId: string;
  order: string[];
  reasonEs: string;
  reasonEn: string;
}

/** Puerto: quien predice el cuadro y los grupos. La implementación real llama a Claude. */
export interface AiPredictor {
  predict(request: PredictionRequest): Promise<RawAiPick[]>;
  predictGroups(request: GroupPredictionRequest): Promise<RawAiGroupPick[]>;
}
