import type { ImportedTeam, TournamentSource } from "@/domain/pickem/tournament-source";
import { trimRoster } from "@/domain/pickem/tournament-source";

const HOST = "liquipedia.net";
const WIKI = "rocketleague";
const API = `https://${HOST}/${WIKI}/api.php`;
// Liquipedia pide identificar la aplicación con una forma de contacto
const USER_AGENT = "Crow6PickemImporter/1.0 (https://crow6esports.com)";
// Sus normas: como mucho una petición cada 2 segundos
const REQUEST_GAP_MS = 2100;
// Límite de títulos por petición de la API
const MAX_TITLES = 50;

/** Título de la página a partir de su dirección. Solo páginas de Rocket League en Liquipedia. */
export function pageTitleFrom(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== HOST) return null;
  const prefix = `/${WIKI}/`;
  if (!parsed.pathname.startsWith(prefix)) return null;
  const title = decodeURIComponent(parsed.pathname.slice(prefix.length)).replace(/_/g, " ");
  return title && !title.includes(":") ? title : null;
}

/** El bloque {{Nombre ...}} que empieza en `start`, respetando las plantillas anidadas. */
function templateAt(text: string, start: number): string {
  let depth = 0;
  for (let index = start; index < text.length - 1; index++) {
    if (text.startsWith("{{", index)) {
      depth++;
      index++;
    } else if (text.startsWith("}}", index)) {
      depth--;
      index++;
      if (depth === 0) return text.slice(start, index + 1);
    }
  }
  return text.slice(start);
}

function templates(text: string, name: string): string[] {
  const found: string[] = [];
  const pattern = new RegExp(`\\{\\{\\s*${name}\\s*\\|`, "gi");
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const block = templateAt(text, match.index);
    found.push(block);
    pattern.lastIndex = match.index + block.length;
  }
  return found;
}

/** Los parámetros de primer nivel de una plantilla: posicionales y con nombre. */
function params(block: string): { positional: string[]; named: Map<string, string> } {
  const inner = block.slice(2, -2);
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (let index = 0; index < inner.length; index++) {
    const pair = inner.slice(index, index + 2);
    if (pair === "{{" || pair === "[[") {
      depth++;
      current += pair;
      index++;
    } else if ((pair === "}}" || pair === "]]") && depth > 0) {
      depth--;
      current += pair;
      index++;
    } else if (inner[index] === "|" && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += inner[index];
    }
  }
  parts.push(current);
  const positional: string[] = [];
  const named = new Map<string, string>();
  for (const part of parts.slice(1)) {
    const eq = part.indexOf("=");
    const key = eq > 0 ? part.slice(0, eq).trim() : "";
    if (key && /^[\w-]+$/.test(key)) named.set(key.toLowerCase(), part.slice(eq + 1).trim());
    else positional.push(part.trim());
  }
  return { positional, named };
}

const clean = (value: string) =>
  value
    .replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();

/** Jugadores de una lista de {{Person}}: sin staff ni entrenadores, titulares antes que suplentes. */
export function playersFrom(block: string): string[] {
  const starters: string[] = [];
  const subs: string[] = [];
  for (const person of templates(block, "Person")) {
    const { positional, named } = params(person);
    const role = (named.get("role") ?? "").toLowerCase();
    if (named.get("type") === "staff" || role === "coach" || role === "analyst") continue;
    const id = clean(named.get("id") ?? positional[0] ?? "");
    if (!id) continue;
    (named.get("status") === "sub" ? subs : starters).push(id);
  }
  return trimRoster(starters, subs);
}

export interface ParsedParticipant {
  name: string;
  players: string[];
  /** Sus jugadores vienen de la página del equipo. */
  imported: boolean;
}

/** Los participantes de la página del torneo ({{TeamParticipants}} con un {{Opponent}} por equipo). */
export function parseParticipants(wikitext: string): ParsedParticipant[] {
  const section = templates(wikitext, "TeamParticipants")[0];
  if (!section) return [];
  return templates(section, "Opponent").map((opponent) => {
    const { positional, named } = params(opponent);
    return {
      name: clean(positional[0] ?? ""),
      players: playersFrom(named.get("players") ?? ""),
      imported: named.get("import") === "true",
    };
  });
}

/** Seeds y regiones de la tabla de seeding (seedN_team, seedN_regional=EU1…). */
export function parseSeeding(wikitext: string): Map<string, { seed: number; region: string }> {
  const seeding = new Map<string, { seed: number; region: string }>();
  const table = templates(wikitext, "RLCSSeedingTable")[0];
  if (!table) return seeding;
  const { named } = params(table);
  for (const [key, value] of named) {
    const match = /^seed(\d+)_team$/.exec(key);
    if (!match || !value) continue;
    const regional = named.get(`seed${match[1]}_regional`) ?? "";
    seeding.set(clean(value), {
      seed: Number(match[1]),
      region: regional.replace(/\d+$/, "").trim() || "INT",
    });
  }
  return seeding;
}

/** La plantilla activa de la página de un equipo ({{Squad|status=active}} sin staff). */
export function parseActiveSquad(wikitext: string): string[] {
  const squad = templates(wikitext, "Squad").find((block) => {
    const { named } = params(block);
    return named.get("status") === "active" && named.get("type") !== "staff";
  });
  return squad ? playersFrom(squad) : [];
}

/**
 * Junta participantes, seeding y plantillas importadas en la lista final de equipos. `canonical`
 * traduce un nombre a su página real: "NIP" y "Ninjas in Pyjamas" son el mismo equipo.
 */
export function buildTeams(
  participants: readonly ParsedParticipant[],
  seeding: ReadonlyMap<string, { seed: number; region: string }>,
  squads: ReadonlyMap<string, string[]>,
  canonical: (name: string) => string = (name) => name,
): ImportedTeam[] {
  const seedByName = new Map([...seeding].map(([name, value]) => [name.toLowerCase(), value]));
  const seedByPage = new Map(
    [...seeding].map(([name, value]) => [canonical(name).toLowerCase(), value]),
  );
  return participants.map((participant, index) => {
    const seeded =
      seedByName.get(participant.name.toLowerCase()) ??
      seedByPage.get(canonical(participant.name).toLowerCase());
    return {
      name: participant.name,
      seed: seeded?.seed ?? (seeding.size > 0 ? 0 : index + 1),
      region: seeded?.region ?? "INT",
      players: participant.imported
        ? (squads.get(participant.name.toLowerCase()) ?? [])
        : participant.players,
    };
  });
}

type Fetcher = typeof fetch;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Contenido de varias páginas en una sola petición, siguiendo redirecciones. */
async function fetchPages(fetcher: Fetcher, titles: readonly string[]) {
  const query = new URLSearchParams({
    action: "query",
    prop: "revisions",
    rvprop: "content",
    rvslots: "main",
    redirects: "1",
    format: "json",
    formatversion: "2",
    titles: titles.join("|"),
  });
  const response = await fetcher(`${API}?${query}`, {
    headers: { "User-Agent": USER_AGENT, "Accept-Encoding": "gzip" },
  });
  if (!response.ok) throw new Error(`Liquipedia answered ${response.status}`);
  const body = (await response.json()) as {
    query?: {
      redirects?: { from: string; to: string }[];
      normalized?: { from: string; to: string }[];
      pages?: {
        title: string;
        missing?: boolean;
        revisions?: { slots: { main: { content: string } } }[];
      }[];
    };
  };
  const renamed = new Map<string, string>();
  for (const step of [...(body.query?.normalized ?? []), ...(body.query?.redirects ?? [])]) {
    renamed.set(step.from, renamed.get(step.to) ?? step.to);
  }
  const content = new Map<string, string>();
  for (const page of body.query?.pages ?? []) {
    const text = page.revisions?.[0]?.slots.main.content;
    if (!page.missing && text) content.set(page.title, text);
  }
  const resolve = (title: string) => {
    let resolved = title;
    while (renamed.has(resolved)) resolved = renamed.get(resolved)!;
    return resolved;
  };
  return {
    content: (title: string) => content.get(resolve(title)) ?? null,
    resolve,
  };
}

export function createLiquipediaTournamentSource(fetcher: Fetcher = fetch): TournamentSource {
  return {
    async fetchTeams(url) {
      const title = pageTitleFrom(url);
      if (!title) return null;
      const page = (await fetchPages(fetcher, [title])).content(title);
      if (!page) return null;

      const participants = parseParticipants(page);
      const seeding = parseSeeding(page);
      const known = new Set(participants.map((item) => item.name.toLowerCase()));
      const unmatchedSeeds = [...seeding.keys()].filter((name) => !known.has(name.toLowerCase()));
      const imported = participants.filter((item) => item.imported).map((item) => item.name);

      // Una sola petición más: plantillas importadas y nombres que no casan con el seeding
      const extra = [
        ...new Set([
          ...imported,
          ...unmatchedSeeds,
          ...(unmatchedSeeds.length > 0 ? participants.map((item) => item.name) : []),
        ]),
      ];
      if (extra.length === 0) return buildTeams(participants, seeding, new Map());
      await wait(REQUEST_GAP_MS);
      const pages = await fetchPages(fetcher, extra.slice(0, MAX_TITLES));
      const squads = new Map(
        imported.map((name) => [name.toLowerCase(), parseActiveSquad(pages.content(name) ?? "")]),
      );
      return buildTeams(participants, seeding, squads, pages.resolve);
    },
  };
}
