import { expect, test } from "@playwright/test";

const QUOTES = {
  es: ["La experiencia con Rasobe ha sido fantástica", "Siempre agradecido con Rasobe"],
  en: ["Working with Rasobe has been fantastic", "Always grateful to Rasobe"],
} as const;

const HIGHLIGHTS = {
  es: [
    "2000 MMR en 2s · 1700 MMR en 3s",
    "1500 → 1791 MMR en 3 meses",
    "De 1717 a 1922 MMR",
    "De 1490 a 1763 MMR",
  ],
  en: [
    "2000 MMR in 2s · 1700 MMR in 3s",
    "1500 → 1791 MMR in 3 months",
    "From 1717 to 1922 MMR",
    "From 1490 to 1763 MMR",
  ],
} as const;

for (const locale of ["es", "en"] as const) {
  for (const path of [`/${locale}/coaching`, `/${locale}`]) {
    test(`renders the testimonials in the server HTML of ${path}`, async ({ request }) => {
      const html = await (await request.get(path)).text();

      for (const text of [
        ...QUOTES[locale],
        ...HIGHLIGHTS[locale].flatMap((h) => h.split(" · ")),
      ]) {
        expect(html).toContain(text);
      }
    });
  }

  test(`${locale} coaching shows them before the final CTA`, async ({ page }) => {
    await page.goto(`/${locale}/coaching`);
    const section = page.locator(".testimonials");

    await expect(section.locator("blockquote")).toHaveCount(5);
    await expect(section.locator("figcaption cite").first()).toHaveText("Jerry");

    const order = await page.evaluate(() => {
      const nodes = [".testimonials", ".coaching-cta"].map((s) => document.querySelector(s));
      return nodes[0]!.compareDocumentPosition(nodes[1]!) & Node.DOCUMENT_POSITION_FOLLOWING;
    });
    expect(order).toBeTruthy();
  });

  test(`${locale} home shows them after the coaching banner`, async ({ page }) => {
    await page.goto(`/${locale}`);
    await expect(page.locator(".testimonials")).toHaveCount(1);
    await expect(page.locator(".coaching-banner__cta")).toHaveAttribute(
      "href",
      `/${locale}/coaching`,
    );
  });
}

test("does not show the testimonials on the tryouts page", async ({ page }) => {
  for (const path of ["/es/join/player", "/en/join/player"]) {
    await page.goto(path);
    await expect(page.locator(".testimonials")).toHaveCount(0);
  }
});

test("does not publish Review or AggregateRating structured data", async ({ request }) => {
  for (const path of ["/es/coaching", "/es"]) {
    const html = await (await request.get(path)).text();

    expect(html).not.toMatch(/"@type"\s*:\s*"(Review|AggregateRating)"/);
  }
});

test("a long testimonial is cut on mobile and can be read whole", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/es/coaching");
  const slide = page.locator(".testimonials__item").first();
  const quote = slide.locator("[data-quote]");
  const cut = (await quote.boundingBox())!.height;

  await slide.getByRole("button", { name: "Leer entera" }).click();
  expect((await quote.boundingBox())!.height).toBeGreaterThan(cut);
  await expect(slide.locator("[data-more]")).toBeHidden();
});

test.describe("carousel", () => {
  test("moves between testimonials with the arrows and the dots", async ({ page }) => {
    await page.goto("/es/coaching");
    const section = page.locator(".testimonials");
    const previous = section.getByRole("button", { name: "Opinión anterior" });
    const next = section.getByRole("button", { name: "Siguiente opinión" });
    const counter = section.locator("[data-current]");

    await expect(section.getByRole("group")).toHaveCount(5);
    await expect(counter).toHaveText("01");
    await expect(previous).toBeDisabled();

    await next.click();
    await expect(counter).toHaveText("02");
    await expect(previous).toBeEnabled();
    await expect(section.getByRole("button", { name: "Ir a la opinión 2" })).toHaveAttribute(
      "aria-current",
      "true",
    );

    await section.getByRole("button", { name: "Ir a la opinión 5" }).click();
    await expect(counter).toHaveText("05");
    await expect(next).toBeDisabled();
  });

  test("labels the controls in English and renders no empty affiliation", async ({ page }) => {
    await page.goto("/en/coaching");
    const section = page.locator(".testimonials");

    await expect(section.getByRole("button", { name: "Next testimonial" })).toBeVisible();
    await expect(section.locator(".testimonials__affiliation:empty")).toHaveCount(0);
  });
});
