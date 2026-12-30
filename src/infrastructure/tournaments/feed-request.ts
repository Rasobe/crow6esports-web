import { z } from "zod";

/**
 * Lo llaman las páginas que OBS abre desde el disco (origen «null» o «http://absolute»). Sin
 * cookies: mandan la clave, así que se puede abrir a cualquier origen.
 */
export const FEED_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
} as const;

export const feedJson = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...FEED_HEADERS, "Content-Type": "application/json" },
  });

export const readFeedKey = (request: Request): string | null =>
  /^Bearer (crow6_[A-Za-z0-9]{32})$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;

/** El juego deja poner cualquier cosa: se limpia y se recorta en vez de perder lo que llega. */
export const feedText = (max: number) =>
  z.string().transform((value) => [...value.replace(/\p{Cc}/gu, "").trim()].slice(0, max).join(""));

export const sideSchema = z.enum(["blue", "orange"]);
export const playerNameSchema = feedText(32).transform((value) => value || "?");
export const accountSchema = feedText(128)
  .nullable()
  .transform((value) => value || null);
