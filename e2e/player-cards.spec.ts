import { expect, test } from "@playwright/test";

for (const [locale, name] of [
  ["es", "Ver perfil de Pychake"],
  ["en", "View Pychake's profile"],
] as const) {
  test(`${locale}: a home player card opens that player on the team page`, async ({ page }) => {
    await page.goto(`/${locale}`);
    await page.getByRole("link", { name }).click();

    await expect(page).toHaveURL(new RegExp(`/${locale}/team#pychake$`));
    await expect(page.locator("article#pychake")).toBeInViewport();
  });
}

test("the social links of a home card keep opening in a new tab", async ({ page }) => {
  await page.goto("/es");
  const card = page.locator(".player-card#pychake");
  await card.scrollIntoViewIfNeeded();
  const link = card.locator(".player-card__social-link").first();

  await expect(link).toHaveAttribute("target", "_blank");
  const box = await link.boundingBox();
  const topElement = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest("a")?.className ?? "",
    { x: (box?.x ?? 0) + (box?.width ?? 0) / 2, y: (box?.y ?? 0) + (box?.height ?? 0) / 2 },
  );
  expect(topElement).toContain("player-card__social-link");
});
