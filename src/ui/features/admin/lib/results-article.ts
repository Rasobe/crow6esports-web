import type { TournamentPage } from "@/application/tournaments/tournaments";
import { isParticipant, type PublicEntry } from "@/domain/tournaments/entry";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { createTranslator, formatDate, localizePath, type Locale } from "@/ui/i18n";
import { tournamentPath } from "@/ui/shared/lib/tournament-path";
import { ROUTES } from "@config/routes";

/** El límite del extracto en la colección de noticias (`content.config.ts`). */
export const EXCERPT_MAX = 160;
/** La portada hasta que el staff suba una foto del torneo. */
export const DEFAULT_RESULTS_COVER = "/images/og-crow6.jpg";

export interface ResultsArticle {
  locale: Locale;
  slug: string;
  title: string;
  excerpt: string;
  cover: string;
  coverAlt: string;
  translationSlug: string;
  /** YYYY-MM-DD, el día en que se genera. */
  date: string;
  /** El cuerpo en MDX, lo que va en el campo «Cuerpo» de Keystatic. */
  body: string;
  /** El fichero entero (frontmatter + cuerpo), para `content/news/<slug>.mdx`. */
  file: string;
}

const OTHER_LOCALE: Record<Locale, Locale> = { es: "en", en: "es" };

/** Un slug por idioma: en noticias tiene que ser único entre los dos. */
export const resultsSlug = (locale: Locale, tournamentSlug: string) =>
  locale === "es" ? `resultados-${tournamentSlug}` : `${tournamentSlug}-results`;

/**
 * Los nombres los escriben los jugadores: en MDX, llaves, ángulos y marcas de formato se
 * interpretarían como código o como estilo.
 */
export const escapeMdx = (text: string) =>
  text.replace(/[\\`*_{}[\]<>#|~!]/g, (char) => `\\${char}`);

/** Corta en una palabra y añade "…" si no cabe. */
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 0)) || cut}…`;
}

/** YYYY-MM-DD en hora de Madrid, como lo guarda Keystatic. */
const isoDay = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(date);

/** La serie que decidió el título: el reset de la final si se jugó, si no la final. */
function decisiveMatch(matches: readonly TournamentMatch[]): TournamentMatch | null {
  const reset = matches.find((match) => match.side === "final" && match.round === 2);
  if (reset?.teamAId && reset.winnerId) return reset;
  return (
    matches.find((match) => match.side === "final" && match.round === 1 && match.winnerId) ?? null
  );
}

const yaml = (value: string) => JSON.stringify(value);

/**
 * El borrador de la noticia con los resultados de un torneo terminado, en un idioma. Null si el
 * torneo es privado (su enlace lleva un código secreto) o aún no tiene campeón.
 */
export function buildResultsArticle(
  page: TournamentPage,
  locale: Locale,
  now: Date,
): ResultsArticle | null {
  const { tournament, champion, podium, totals, forecast, matches, entries } = page;
  const final = decisiveMatch(matches);
  if (tournament.isPrivate || tournament.status !== "finished" || !champion || !final) return null;

  const t = createTranslator(locale, "tournament_article");
  const formats = createTranslator(locale, "tournaments");
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const runnerUp = byId.get(final.teamAId === champion.id ? final.teamBId! : final.teamAId!);
  const championIsA = final.teamAId === champion.id;
  const won = championIsA ? final.scoreA : final.scoreB;
  const lost = championIsA ? final.scoreB : final.scoreA;
  const solo = tournament.mode === "1v1";
  const teams = entries.filter(isParticipant).length;
  const name = (entry: PublicEntry | undefined) => escapeMdx(entry?.name ?? "?");
  const plain = {
    champion: champion.name,
    runnerUp: runnerUp?.name ?? "?",
    tournament: tournament.name,
  };

  const title = t("title", plain);
  const slug = resultsSlug(locale, tournament.slug);
  const excerpt = clip(
    t("excerpt", { ...plain, score: `${won}-${lost}`, mode: tournament.mode }),
    EXCERPT_MAX,
  );

  const roster = (entry: PublicEntry) =>
    solo || entry.players.length === 0
      ? ""
      : ` (${entry.players.map((player) => escapeMdx(player.displayName)).join(", ")})`;
  const placeLabel = (place: number, placeTo: number | null) =>
    place === 1
      ? t("place.champion")
      : place === 2
        ? t("place.runner_up")
        : placeTo && placeTo > place
          ? t("place.shared", { from: place, to: placeTo })
          : t("place.nth", { place });

  const games = championIsA ? final.games : final.games?.map(({ a, b }) => ({ a: b, b: a }));

  const tournamentUrl = localizePath(locale, tournamentPath(tournament.slug));
  const listUrl = localizePath(locale, ROUTES.tournaments);
  const lines = [
    `{/* ${t("hint")} */}`,
    "",
    t("intro", {
      date: formatDate(locale, new Date(tournament.startsAt)),
      tournament: escapeMdx(tournament.name),
      mode: tournament.mode,
      format: formats(`formats.${tournament.format}`).toLowerCase(),
      count: teams,
      unit: t(solo ? "players" : "teams"),
      champion: name(champion),
    }),
    "",
    `## ${t("final_title")}`,
    "",
    t("final", { champion: name(champion), runnerUp: name(runnerUp), score: `${won}-${lost}` }),
    ...(games && games.length > 0
      ? ["", t("final_games", { games: games.map(({ a, b }) => `${a}-${b}`).join(", ") })]
      : []),
    ...(final.isForfeit ? ["", t("final_forfeit")] : []),
    "",
    `## ${t("podium_title")}`,
    "",
    ...podium.map(
      ({ entry, place, placeTo }) =>
        `- **${placeLabel(place!, placeTo)}:** ${name(entry)}${roster(entry)}`,
    ),
    "",
    `## ${t("numbers_title")}`,
    "",
    `- ${totals.series === 1 ? t("numbers_series_one") : t("numbers_series", { count: totals.series })}`,
    ...(totals.games > 0
      ? [`- ${t("numbers_games", { games: totals.games, goals: totals.goals })}`]
      : []),
    ...(forecast
      ? [
          `- ${
            forecast.champion.id === champion.id
              ? t("ai_right", { champion: name(champion) })
              : t("ai_wrong", { predicted: name(forecast.champion) })
          }`,
        ]
      : []),
    "",
    `## ${t("bracket_title")}`,
    "",
    t("bracket", { tournamentUrl, listUrl }),
    "",
  ];
  const body = lines.join("\n");
  const translationSlug = resultsSlug(OTHER_LOCALE[locale], tournament.slug);
  const coverAlt = t("cover_alt", plain);
  const date = isoDay(now);

  const file = [
    "---",
    `title: ${yaml(title)}`,
    `locale: ${locale}`,
    `date: ${date}`,
    `excerpt: ${yaml(excerpt)}`,
    `cover: ${yaml(DEFAULT_RESULTS_COVER)}`,
    `coverAlt: ${yaml(coverAlt)}`,
    `translationSlug: ${translationSlug}`,
    "---",
    "",
    body,
  ].join("\n");

  return {
    locale,
    slug,
    title,
    excerpt,
    cover: DEFAULT_RESULTS_COVER,
    coverAlt,
    translationSlug,
    date,
    body,
    file,
  };
}
