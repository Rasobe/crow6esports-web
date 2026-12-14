import type { PredictionSeries } from "@/domain/brackets/bracket-path";
import type { EventFormat, PickemTeam } from "./pickem-event";
import type { SeriesSide } from "./pickem-series";
import type { GroupZone } from "./pickem-stage";

export type { PredictionSeries };

/** Una serie ya jugada: contexto de cómo va el torneo cuando se actualiza la predicción. */
export interface PlayedSeries {
  side: SeriesSide;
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
