import { expect, test, type Page } from "@playwright/test";
import { TRYOUTS_GUIDE } from "../config/guides";

const ORIGIN = "https://crow6esports.com";
const LOCALES = ["es", "en"] as const;

const jsonLd = (page: Page) =>
  page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? "")));

for (const locale of LOCALES) {
  const path = `/${locale}/guides/${TRYOUTS_GUIDE[locale]}`;

  test(`the ${locale} player card opens the tryouts guide`, async ({ page }) => {
    await page.goto(`/${locale}/join`);
    await page.locator(`main a[href="${path}"]`).click();

    await expect(page).toHaveURL(path);
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  });

  test(`the old ${locale} guides list sends to the join page`, async ({ page }) => {
    await page.goto(`/${locale}/guides`);
    await expect(page).toHaveURL(`/${locale}/join`);
  });

  test(`${path} is signed by the coach and declares its translation`, async ({ page }) => {
    await page.goto(path);

    const article = (await jsonLd(page)).find((entry) => entry["@type"] === "Article");
    expect(article.author).toMatchObject({ "@type": "Person", name: "Rasobe" });
    expect((await page.title()).length).toBeLessThanOrEqual(60);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", ORIGIN + path);
    for (const other of LOCALES) {
      await expect(page.locator(`link[rel="alternate"][hreflang="${other}"]`)).toHaveAttribute(
        "href",
        `${ORIGIN}/${other}/guides/${TRYOUTS_GUIDE[other]}`,
      );
    }
  });
}

test("lists the guides in the sitemap", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  for (const locale of LOCALES) {
    expect(xml).not.toContain(`${ORIGIN}/${locale}/guides<`);
    expect(xml).toContain(`${ORIGIN}/${locale}/guides/${TRYOUTS_GUIDE[locale]}<`);
  }
});
