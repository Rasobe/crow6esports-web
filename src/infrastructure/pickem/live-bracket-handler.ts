import { getLiveBracket } from "@/application/pickem/live-bracket";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { slugSchema } from "./pickem-admin-schemas";

interface LiveBracketDeps {
  getRepository: () => PickemRepository;
  getStageRepository?: () => PickemStageRepository;
}

/**
 * La CDN guarda la respuesta 15 s y sirve la anterior mientras refresca: con miles de
 * visitantes refrescando cada 30 s, a Supabase le llega como mucho una consulta cada 15 s.
 */
export const LIVE_CACHE_CONTROL = "public, max-age=0, s-maxage=15, stale-while-revalidate=30";

const json = (body: unknown, status: number, cacheControl: string) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": cacheControl },
  });

export function createLiveBracketHandler({ getRepository, getStageRepository }: LiveBracketDeps) {
  return async (rawSlug: string | undefined): Promise<Response> => {
    const slug = slugSchema.safeParse(rawSlug);
    if (!slug.success) return json({ error: "not_found" }, 404, "no-store");

    try {
      const live = await getLiveBracket(getRepository(), slug.data, getStageRepository?.());
      return live
        ? json(live, 200, LIVE_CACHE_CONTROL)
        : json({ error: "not_found" }, 404, LIVE_CACHE_CONTROL);
    } catch (error) {
      console.error("Live bracket could not be read", error);
      return json({ error: "unavailable" }, 503, "no-store");
    }
  };
}
