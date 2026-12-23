import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createSupabaseSeriesForecastRepository } from "@/infrastructure/tournaments/series-forecast.supabase-repository";
import { createPlayer, serviceClient, unique } from "./support/supabase";
import { createFinishedSoloTournament, createLiveSoloTournament } from "./support/tournaments";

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

test("the next series scene and the series page show the AI forecast", async ({ page }) => {
  const ana = await createPlayer(unique("Ana"));
  const bea = await createPlayer(unique("Bea"));
  const { tournament, matches } = await createLiveSoloTournament([ana, bea]);
  const final = matches.find((match) => match.teamAId && match.teamBId)!;
  const scene = page.locator(".scene");

  await page.goto(`/es/tournaments/${tournament.slug}/scene/next`);
  await expect(scene.locator(".scene__player")).toHaveCount(2);
  await expect(scene.locator(".scene__forecast")).toContainText("aún no ha dado su predicción");

  await createSupabaseSeriesForecastRepository(serviceClient()).save(tournament.id, [
    {
      matchId: final.id,
      teamAId: final.teamAId!,
      teamBId: final.teamBId!,
      winnerId: final.teamBId!,
      winnerMaps: 2,
      loserMaps: 1,
      chance: 61,
      reason: { es: "Llega con mejor rango.", en: "Higher ranks." },
    },
  ]);
  await page.reload();
  const forecast = scene.locator(".scene__forecast");
  await expect(forecast).toContainText("Predicción IA");
  await expect(forecast.locator(".is-favourite")).toContainText("61 %");
  await expect(forecast).toContainText("gana 2-1");
  await expect(forecast).toContainText("Llega con mejor rango.");

  await page.goto(`/es/tournaments/${tournament.slug}/m/1`);
  const card = page.locator(".match-forecast");
  await expect(card).toContainText("Predicción IA");
  await expect(card).toContainText("gana 2-1 (61 %)");
  await expect(card).toContainText("Llega con mejor rango.");
});

test("the podium scene fits any window, with the champion on the first step", async ({ page }) => {
  const ana = await createPlayer(unique("Ana"));
  const bea = await createPlayer(unique("Bea"));
  const { slug } = await createFinishedSoloTournament([ana, bea]);

  for (const { layout, width, height } of [
    { layout: "horizontal", width: 1920, height: 1080 },
    { layout: "horizontal", width: 1536, height: 730 },
    { layout: "vertical", width: 1080, height: 1920 },
    { layout: "vertical", width: 1536, height: 730 },
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`/es/tournaments/${slug}/scene/podium?layout=${layout}`);
    const steps = page.locator(".scene__step");
    await expect(steps).toHaveCount(2);
    await expect(steps.first()).toContainText(ana.name);
    await expect(steps.first().getByRole("img", { name: "1.º", exact: true })).toBeVisible();
    await expect(steps.nth(1)).toContainText(bea.name);
    for (const part of [page.getByRole("heading"), steps.first(), steps.nth(1)]) {
      await expect(part).toBeInViewport({ ratio: 1 });
    }
  }
});
