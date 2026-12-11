import type { APIRoute } from "astro";
import { getLiveSnapshot } from "@/application/pickem/live-snapshot";
import { container } from "@/infrastructure/container";
import { isLocale } from "@/ui/i18n";
import { renderLiveSnapshotImage } from "@/ui/features/pickem/og/render-live-snapshot-image";

const noStore = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/** La imagen social del Pick'em con el marcador en directo: /api/pickem/live-image?l=<idioma> */
export const GET: APIRoute = async ({ url }) => {
  try {
    const snapshot = await getLiveSnapshot(container.pickemRepository, container.leaderboardReader);
    if (!snapshot) return noStore(404);
    const lang = url.searchParams.get("l") ?? undefined;
    return await renderLiveSnapshotImage({
      snapshot,
      locale: isLocale(lang) ? lang : "es",
      origin: url.origin,
    });
  } catch (error) {
    console.error("Live snapshot image could not be rendered", error);
    return noStore(503);
  }
};

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
