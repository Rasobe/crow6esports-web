import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, unique } from "./support/supabase";
import { createLiveSoloTournament } from "./support/tournaments";

requireLocalSupabase();

test("the OBS scenes show the tournament and the next series", async ({ page }) => {
  const ana = await createPlayer(unique("Ana"));
  const bea = await createPlayer(unique("Bea"));
  const { tournament } = await createLiveSoloTournament([ana, bea]);
  const scene = page.locator(".scene");

  await page.goto(`/es/tournaments/${tournament.slug}/scene/next`);
  await expect(scene.getByRole("heading")).toHaveText("Siguiente partido");
  await expect(scene).toContainText(tournament.name);
  await expect(scene.locator(".scene__team")).toHaveCount(2);

  await page.goto(`/es/tournaments/${tournament.slug}/scene/starting?layout=vertical&bare`);
  await expect(scene).toHaveClass(/scene--vertical/);
  await expect(scene).toHaveClass(/scene--bare/);
  await expect(scene).toContainText("Primera serie");

  await page.goto(`/en/tournaments/${tournament.slug}/scene/brb`);
  await expect(scene.getByRole("heading")).toHaveText("Be right back");
  await expect(scene.locator(".scene__team")).toHaveCount(0);

  const unknown = await page.goto(`/es/tournaments/${tournament.slug}/scene/intro`);
  expect(unknown?.status()).toBe(404);
});
