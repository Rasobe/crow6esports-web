import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, signIn, unique } from "./support/supabase";

requireLocalSupabase();

test("the member menu closes on an outside click or Escape", async ({ browser, baseURL }) => {
  const captain = await createPlayer(unique("Capi"));
  const context = await browser.newContext({ baseURL });
  await signIn(context, captain, baseURL!);
  const page = await context.newPage();

  await page.goto("/es/account/teams");
  await page.getByLabel("Nombre del equipo").fill(unique("Cuervos"));
  await page.getByRole("textbox", { name: "Tag", exact: true }).fill("CRW");
  await page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(page).toHaveURL(/\/es\/community\/teams\/[0-9a-f-]{36}/);
  await page.waitForLoadState("networkidle");

  const trigger = page.locator(".member-menu__trigger");
  const panel = page.locator(".member-menu__panel");
  await trigger.click();
  await expect(panel).toBeVisible();
  await page.locator(".team-roster__count").first().click();
  await expect(panel).toBeHidden();

  await trigger.click();
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
  await context.close();
});
