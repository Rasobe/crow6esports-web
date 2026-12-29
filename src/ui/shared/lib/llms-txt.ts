import { CLUB } from "@config/club";
import { COACHING, LAUNCH_PRICE_ENDS } from "@config/coaching";
import { CROW_CUP } from "@config/crow-cup";
import { ROUTES } from "@config/routes";
import { siteConfig, socialLinks } from "@config/site";
import { getCoachingPricing } from "@/application/coaching/get-coaching-pricing";
import type { IndexableSite } from "@/application/site/get-indexable-site";
import type { Article } from "@/domain/news/article";
import { yearsSince } from "@/domain/site/years";
import { totalPrize } from "@/domain/tournaments/tournament-promo";
import { RECRUITMENT_PATHS } from "@/domain/tryouts/recruitment-path";
import { HALL_OF_FAME_PATH } from "./tournament-path";
import { createTranslator, formatCurrency, formatDate, localizePath, type Locale } from "@/ui/i18n";

interface LlmsLink {
  title: string;
  url: string;
  description?: string;
}

/** El título y la descripción de cada página salen de su SEO: los mismos textos que Google. */
const SEO_NAMESPACES: Record<string, string> = {
  [ROUTES.home]: "home.seo",
  [ROUTES.team]: "team.seo",
  [ROUTES.matches]: "matches.seo",
  [ROUTES.news]: "news.seo",
  [ROUTES.coaching]: "coaching.seo",
  [ROUTES.store]: "store.seo",
  [ROUTES.aboutUs]: "about.seo",
  [ROUTES.join]: "join.seo",
  ...Object.fromEntries(
    RECRUITMENT_PATHS.map((path) => [`${ROUTES.join}/${path}`, `join.paths.${path}.seo`]),
  ),
  [ROUTES.collaborate]: "collaborate.seo",
  [ROUTES.pickem]: "pickem.seo",
  [`${ROUTES.pickem}/play`]: "pickem.play.seo",
  [`${ROUTES.pickem}/ranking`]: "pickem.ranking.seo",
  [`${ROUTES.pickem}/free`]: "pickem.free.seo",
  [`${ROUTES.pickem}/bases`]: "pickem.play.terms.seo",
  [ROUTES.players]: "players.directory.seo",
  [ROUTES.tournaments]: "tournaments.seo",
  [HALL_OF_FAME_PATH]: "tournaments.hall_of_fame.seo",
  [CROW_CUP.route]: "crow_cup.seo",
  [ROUTES.privacy]: "privacy.seo",
  [ROUTES.terms]: "terms.seo",
};

const CLUB_PARAMS = { year: CLUB.foundedYear };

/** Las cifras que rellenan las descripciones, como en cada página: salen de la config. */
function seoParams(locale: Locale) {
  const { startingPrice } = getCoachingPricing(COACHING.plans, LAUNCH_PRICE_ENDS);
  return {
    ...CLUB_PARAMS,
    years: yearsSince(COACHING.coach.startYear),
    price: formatCurrency(locale, startingPrice.individual, COACHING.currency),
    prize: formatCurrency(locale, totalPrize(CROW_CUP), CROW_CUP.currency),
    teamPrice: formatCurrency(locale, startingPrice.teams, COACHING.currency),
  };
}
const url = (locale: Locale, path: string) => `${siteConfig.url}${localizePath(locale, path)}`;
// Los corchetes romperían el enlace en Markdown
const linkText = (text: string) => text.replace(/[[\]]/g, "");

const linkLine = ({ title, url, description }: LlmsLink) =>
  `- [${linkText(title)}](${url})${description ? `: ${description}` : ""}`;

const section = (title: string, links: readonly LlmsLink[]) =>
  links.length === 0 ? [] : [`## ${title}`, "", ...links.map(linkLine), ""];

function pageLink(locale: Locale, route: string): LlmsLink | null {
  const namespace = SEO_NAMESPACES[route];
  if (!namespace) return null;
  const t = createTranslator(locale, namespace);
  const params = seoParams(locale);
  return {
    title: t("title", params),
    url: url(locale, route),
    description: t("description", params),
  };
}

const LEGAL_ROUTES: readonly string[] = [ROUTES.terms, ROUTES.privacy];

const isPredictions = (route: string) =>
  route === ROUTES.pickem || route.startsWith(`${ROUTES.pickem}/`);

/**
 * El llms.txt (https://llmstxt.org): un resumen en Markdown de la web para los asistentes de IA,
 * con las mismas páginas públicas que el sitemap. En español, con un apartado en inglés.
 */
export function buildLlmsTxt(site: IndexableSite): string {
  const locale: Locale = "es";
  const t = createTranslator(locale, "llms");
  const tEn = createTranslator("en", "llms");
  const links = (routes: readonly string[], lang: Locale) =>
    routes.flatMap((route) => pageLink(lang, route) ?? []);

  const main = site.routes.filter(
    (route) => !isPredictions(route) && !LEGAL_ROUTES.includes(route),
  );
  const predictions = site.routes.filter(isPredictions);
  const events = site.predictionEvents.map(({ route, name }) => ({
    title: t("event", { name }),
    url: url(locale, route),
  }));
  const tFormats = createTranslator(locale, "tournaments.formats");
  const tournaments = site.tournaments.map(({ route, name, mode, format, startsAt }) => ({
    title: name,
    url: url(locale, route),
    description: [mode, tFormats(format), formatDate(locale, new Date(startsAt))].join(" · "),
  }));
  const articlesIn = (lang: Locale, route: string, articles: readonly Article[]) =>
    articles
      .filter((article) => article.locale === lang)
      .map((article) => ({
        title: article.title,
        url: url(lang, `${route}/${article.slug}`),
        description: article.excerpt,
      }));
  const optional: LlmsLink[] = [
    ...links(
      LEGAL_ROUTES.filter((route) => site.routes.includes(route)),
      locale,
    ),
    ...socialLinks.map(({ label, href }) => ({ title: label, url: href })),
  ];

  return [
    `# ${siteConfig.name}`,
    "",
    `> ${createTranslator(locale, "home.seo")("description", CLUB_PARAMS)}`,
    "",
    t("details", { ...CLUB_PARAMS, game: CLUB.game, email: CLUB.email }),
    "",
    ...section(t("pages"), links(main, locale)),
    ...section(t("predictions"), [...links(predictions, locale), ...events]),
    ...section(t("tournaments"), tournaments),
    ...section(t("guides"), articlesIn(locale, ROUTES.guides, site.guides)),
    ...section(t("news"), articlesIn(locale, ROUTES.news, site.articles)),
    ...section(tEn("in_english"), [
      ...links([...main, ...predictions], "en"),
      ...articlesIn("en", ROUTES.guides, site.guides),
      ...articlesIn("en", ROUTES.news, site.articles),
    ]),
    ...section("Optional", optional),
  ].join("\n");
}
