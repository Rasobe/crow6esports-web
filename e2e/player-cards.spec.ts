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
    await expect(page.getByRole("dialog", { name: "Pychake" })).toBeVisible();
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

test("a team card opens the profile, with its settings, and Escape goes back", async ({ page }) => {
  await page.goto("/es/team", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Ver la ficha de Gato" }).click();
  const profile = page.getByRole("dialog", { name: "Gato", exact: true });
  await expect(profile.getByText("Fennec")).toBeVisible();

  await profile.getByRole("button", { name: /Ver ajustes/ }).click();
  await expect(page.getByRole("dialog", { name: "Ajustes de Gato" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(profile).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(profile).toBeHidden();
});
