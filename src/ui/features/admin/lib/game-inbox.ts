import type { SeriesSlot } from "@/domain/brackets/series";
import type { InboxRequest } from "@/application/tournaments/received-games";

/** `<serie>:<a|b>` en la dirección: de qué serie es la partida y qué equipo iba de azul. */
export function readInboxRequest(params: URLSearchParams): InboxRequest {
  const [matchId, blueSlot] = (params.get("as") ?? "").split(":");
  return {
    gameId: params.get("game"),
    as:
      matchId && (blueSlot === "a" || blueSlot === "b")
        ? { matchId, blueSlot: blueSlot as SeriesSlot }
        : null,
  };
}

/** La mesa con esta partida por revisar, conservando la serie que se está viendo. */
export function gameHref(
  deskPath: string,
  selectedId: string | null,
  gameId: string,
  as?: { matchId: string; blueSlot: SeriesSlot },
): string {
  const params = new URLSearchParams();
  if (selectedId) params.set("m", selectedId);
  params.set("game", gameId);
  if (as) params.set("as", `${as.matchId}:${as.blueSlot}`);
  return `${deskPath}?${params}`;
}
