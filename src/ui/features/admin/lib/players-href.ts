import type { PlayerSearch } from "@/domain/players/player-admin.repository";

/** El listado de jugadores con esa búsqueda, sin los filtros que están como vienen de serie. */
export function playersHref(search: PlayerSearch): string {
  const params = new URLSearchParams();
  if (search.query) params.set("q", search.query);
  if (search.status !== "all") params.set("status", search.status);
  if (search.playlist) params.set("playlist", search.playlist);
  if (search.minMmr !== null) params.set("min", String(search.minMmr));
  if (search.maxMmr !== null) params.set("max", String(search.maxMmr));
  if (search.sort !== "newest") params.set("sort", search.sort);
  if (search.page > 1) params.set("page", String(search.page));
  const text = params.toString();
  return `/admin/players${text ? `?${text}` : ""}`;
}
