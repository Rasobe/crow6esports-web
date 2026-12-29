import AxeBuilder from "@axe-core/playwright";
import { hasNews } from "./support/news-content";
import { expect, test, type Page } from "@playwright/test";
import { COACHING, LAUNCH_PRICE_ENDS } from "../config/coaching";
import { getCoachingPricing } from "../src/application/coaching/get-coaching-pricing";

const PUBLIC_ROUTES = [
  "",
  "/team",
  "/news",
  "/coaching",
  "/store",
  "/about-us",
  "/join",
  "/collaborate",
];

// The Vite dev server answers with a 504 while it re-optimizes dependencies. It is a
// dev tooling artifact, not a site error, so it is ignored; the beforeAll warm-up
// visits every route once to settle the optimizer.
const DEV_SERVER_NOISE = /Outdated Optimize Dep/;

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage({ baseURL: test.info().project.use.baseURL });
  for (const route of PUBLIC_ROUTES) {
    await page.goto(`/es${route}`, { waitUntil: "networkidle" });
  }
  await page.close();
});

for (const locale of ["es", "en"]) {
  for (const route of PUBLIC_ROUTES) {
    test(`has no console errors on /${locale}${route}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error" && !DEV_SERVER_NOISE.test(message.text())) {
          errors.push(message.text());
        }
      });
      page.on("pageerror", (error) => errors.push(error.message));

      await page.goto(`/${locale}${route}`);
      await page.waitForLoadState("networkidle");

      expect(errors).toEqual([]);
    });
  }
}

// axe mide el contraste con el color resultante: un texto a mitad de su fundido de entrada
// daría un falso positivo. Se esperan solo las animaciones finitas (el drift del hero no acaba).
async function settleEntranceAnimations(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished),
    ),
  );
}

// Mantiene el 100 de accesibilidad de Lighthouse: cualquier fallo WCAG A/AA rompe el test
for (const route of PUBLIC_ROUTES) {
  test(`has no accessibility violations on /es${route}`, async ({ page }) => {
    await page.goto(`/es${route}`);
    await page.waitForLoadState("networkidle");
    await settleEntranceAnimations(page);

    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .exclude("astro-dev-toolbar")
      .analyze();

    expect(violations.map(({ id, nodes }) => `${id} (${nodes.length})`)).toEqual([]);
  });
}

test("switches language from the home page", async ({ page }) => {
  await page.goto("/es");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");

  await page.getByRole("button", { name: "Tu cuenta" }).click();
  await page.getByRole("link", { name: "EN", exact: true }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("link", { name: "Full roster" })).toBeAttached();
});

test("navigates through the main navigation", async ({ page }) => {
  await page.goto("/es");
  const nav = page.getByRole("banner").getByRole("navigation");

  for (const [name, path, heading] of [
    ["Plantilla", "/es/team", "Plantilla"],
    ["Noticias", "/es/news", "Noticias"],
    ["Coaching", "/es/coaching", "Coaching"],
    ["Sobre nosotros", "/es/about-us", "Sobre nosotros"],
  ] as const) {
    await nav.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
});

test("shows the sold out store without prices", async ({ page }) => {
  await page.goto("/es/store");
  await expect(page.getByText("Próxima edición", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Agotado").first()).toBeVisible();
  await expect(page.getByText(/€/)).toHaveCount(0);
});

test("keeps the store visible and indexable with an out of stock notice", async ({
  page,
  request,
}) => {
  await page.goto("/es/store");

  const notice = page.getByRole("complementary", { name: "Sin stock por ahora" });
  await expect(notice).toBeVisible();
  await expect(notice.getByText("Próximamente")).toBeVisible();
  await expect(notice.getByRole("link", { name: /Discord/ })).toHaveAttribute(
    "href",
    /discord\.com\/invite\//,
  );
  await expect(notice.getByRole("link", { name: /Instagram/ })).toHaveAttribute(
    "href",
    "https://www.instagram.com/crow6esports",
  );

  // Vídeo y presentación de la camiseta siguen ahí, sin compra ni carrito
  await expect(page.getByRole("tab", { name: "Vídeo" })).toBeVisible();
  await expect(page.getByRole("button", { name: /carrito|comprar/i })).toHaveCount(0);

  // Indexable y en el sitemap, aunque no aparezca en el menú
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/es/store");
  expect(sitemap).toContain("/en/store");

  await page.goto("/en/store");
  await expect(page.getByRole("complementary", { name: "Out of stock for now" })).toBeVisible();
});

test("shows the news empty state and keeps it out of search engines", async ({ page }) => {
  test.skip(hasNews("es"), "Solo aplica mientras no hay artículos en español");

  await page.goto("/es/news");
  await expect(page.getByRole("heading", { name: "Pronto publicaremos noticias" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("describes the club and the coaching service for search engines", async ({ page }) => {
  const structuredTypes = async () =>
    page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
      scripts.flatMap((script) => {
        const data = JSON.parse(script.textContent ?? "");
        // Un bloque puede ser un grafo con varios nodos
        return (data["@graph"] ?? [data]).map((node: { "@type": string }) => node["@type"]);
      }),
    );

  await page.goto("/es");
  expect(await structuredTypes()).toEqual(
    expect.arrayContaining(["Organization", "SportsTeam", "WebSite"]),
  );

  await page.goto("/es/coaching");
  expect(await structuredTypes()).toContain("Service");
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "es_ES");
});

test("renders the coaching packs and single sessions from the config", async ({ page }) => {
  await page.goto("/es/coaching");
  const cards = page.locator(".plan-card");
  const pricing = getCoachingPricing(COACHING.plans, LAUNCH_PRICE_ENDS);
  const packs = [...pricing.plans.individual, ...pricing.plans.teams];
  await expect(cards).toHaveCount(packs.length);

  for (const [index, plan] of packs.entries()) {
    const card = cards.nth(index);
    const mode = index < COACHING.plans.individual.length ? "individual" : "teams";
    const features = COACHING.features[mode];
    const included = features.filter((feature) => feature.tiers.includes(plan.tier));

    await expect(card.locator(".plan-card__amount")).toHaveText(
      new RegExp(`^${plan.current}\\s€$`),
    );
    await expect(card.locator(".plan-card__feature")).toHaveCount(features.length);
    await expect(
      card.locator(".plan-card__feature:not(.plan-card__feature--excluded)"),
    ).toHaveCount(included.length);
  }

  await expect(page.getByText("Recomendado", { exact: true })).toHaveCount(2);
  // La oferta de lanzamiento se anuncia una sola vez y solo mientras esté vigente
  await expect(page.getByText(/^Precio de lanzamiento hasta/)).toHaveCount(
    pricing.launchActive ? 1 : 0,
  );
  await expect(page.locator(".single-card")).toHaveCount(COACHING.singleSessions.length);
  await expect(page.locator(".single-card--free")).toContainText("Gratis");

  // Una sola acción por sección, no un botón por carta
  for (const label of ["Reservar pack individual", "Reservar sesión gratis"]) {
    await expect(page.getByRole("link", { name: label })).toHaveCount(1);
  }
  await page.getByRole("tab", { name: "Equipos" }).click();
  await expect(page.getByRole("link", { name: "Reservar pack de equipo" })).toHaveCount(1);
});

test("on mobile the coaching packs show one tier at a time", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/es/coaching");
  const panel = page.getByRole("tabpanel", { name: "Individual" });
  const visible = panel.locator(".plan-card:visible .plan-card__tier");

  await expect(visible).toHaveText(["Pro"]);
  await panel.getByRole("button", { name: /Elite/ }).click();
  await expect(visible).toHaveText(["Elite"]);
  await expect(panel.getByRole("button", { name: /Elite/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("switches the coaching packs between individual and teams", async ({ page }) => {
  await page.goto("/es/coaching");
  const individual = page.getByRole("tab", { name: "Individual" });
  const teams = page.getByRole("tab", { name: "Equipos" });

  await expect(individual).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "Individual" })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Equipos" })).toBeHidden();

  await individual.focus();
  await page.keyboard.press("ArrowRight");
  await expect(teams).toBeFocused();
  await expect(teams).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "Equipos" })).toBeVisible();
  await expect(page.getByText(/por jugador con/).first()).toBeVisible();
});

test("answers the coaching FAQ and publishes it as structured data", async ({ page }) => {
  await page.goto("/es/coaching");
  const question = page.getByText("¿Hay permanencia?");

  await question.click();
  await expect(page.getByText(/cancelar cuando quieras/)).toBeVisible();

  const types = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((scripts) => scripts.map((s) => JSON.parse(s.textContent ?? "")["@type"]));
  expect(types).toContain("FAQPage");
});

test("keeps the content visible when reduced motion is requested", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/es/coaching");
  await expect(page.getByRole("heading", { name: "Packs de coaching" })).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-motion", /.+/);
  await context.close();
});
