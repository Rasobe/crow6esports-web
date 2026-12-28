import { expect, test, type Page } from "@playwright/test";
import { createOpenEvent, recordResult } from "./support/pickem";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, signIn, unique } from "./support/supabase";

requireLocalSupabase();

const playPath = (slug: string) => `/es/predictions/play?event=${slug}`;

/** Las islas de React no responden hasta hidratarse: Astro quita entonces su atributo `ssr`. */
const hydrated = (page: Page) =>
  page.waitForFunction(() => !document.querySelector("astro-island[ssr]"));

test("asks visitors to sign in before playing", async ({ page }) => {
  const { event } = await createOpenEvent();

  await page.goto(playPath(event.slug));

  await expect(page.getByRole("heading", { name: "Entra para jugar" })).toBeVisible();
  await expect(
    page.locator(".pickem-play").getByRole("link", { name: "Entrar", exact: true }),
  ).toBeVisible();
});

test("a new player accepts the rules, predicts a series and scores in the ranking", async ({
  page,
  context,
  baseURL,
}) => {
  const { event, teams, firstRound } = await createOpenEvent();
  const series = firstRound[0]!;
  const winner = teams.find((team) => team.id === series.teamAId)!;
  const player = await createPlayer(unique("Predictor"), { verified: false });
  await signIn(context, player, baseURL!);

  await page.goto(playPath(event.slug));
  await expect(page.getByRole("heading", { name: "Antes de empezar" })).toBeVisible();
  const name = page.getByLabel(/^Nombre de jugador/);
  await expect(name).toHaveValue(player.name);
  const chosen = unique("Mi nick");
  await name.fill(chosen);
  await page.getByLabel(/He leído y acepto las/).check();
  await page.getByLabel("Tengo 14 años o más.").check();
  await page.getByRole("button", { name: "Empezar a jugar" }).click();
  await expect(page.getByText(`Juegas como ${chosen}`)).toBeVisible();

  await hydrated(page);
  const card = page.locator(".prediction", { hasText: winner.name }).first();
  await card.locator("label.prediction__team", { hasText: winner.name }).click();
  await card.locator("label.prediction__score", { hasText: "3-1" }).click();
  await card.getByRole("button", { name: "Guardar predicción" }).click();
  await expect(card.getByText("✓ Hecha")).toBeVisible();

  // Sigue guardada al volver
  await page.reload();
  await expect(
    page
      .locator(".prediction", { hasText: winner.name })
      .first()
      .getByText(/Gana .* 3-1/),
  ).toBeVisible();

  // El admin pone el resultado exacto: la serie suma y el jugador aparece en el ranking
  await recordResult(series, 3, 1);
  await page.goto(`/es/predictions/ranking?event=${event.slug}`);
  const row = page.getByRole("listitem").filter({ hasText: chosen });
  await expect(row).toContainText("Aciertos: 1 · Predicciones: 1");
  await expect(row).toContainText(/3\s*puntos/);
});
