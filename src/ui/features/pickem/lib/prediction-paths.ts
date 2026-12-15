import { ROUTES } from "@config/routes";

export type PredictionPage = "play" | "ranking";

/** Predecir o el ranking de un evento concreto; sin slug, los del evento destacado. */
export function predictionPagePath(
  page: PredictionPage,
  slug?: string | null,
  params: Record<string, string> = {},
): string {
  const query = new URLSearchParams({ ...(slug ? { event: slug } : {}), ...params }).toString();
  return `${ROUTES.pickem}/${page}${query ? `?${query}` : ""}`;
}
