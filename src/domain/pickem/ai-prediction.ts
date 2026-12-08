import type { SeriesPick } from "./scoring";

/** Predicción de la IA para una serie: puntúa como la de cualquier usuario. */
export interface AiPrediction extends SeriesPick {
  /** 0 a 100. */
  confidence: number;
  reason: { es: string; en: string };
}
