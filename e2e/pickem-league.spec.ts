import { expect, test } from "@playwright/test";
import { addPickemTeam } from "@/application/pickem/pickem-admin";
import { signInStaff } from "./support/admin-login";
import { requireLocalSupabase } from "./support/db-test";
import { pickemRepository } from "./support/pickem";
import { createPlayer, createStaff, serviceClient, signIn, unique } from "./support/supabase";

requireLocalSupabase();

const DAY_MS = 24 * 60 * 60 * 1000;

test("an admin runs a league and a player scores by ranking its table", async ({
  page,
  browser,
  baseURL,
}) => {
  const name = unique("Liga E2E");
  const slug = name.toLowerCase().replaceAll(" ", "-");
  const tomorrow = new Date(Date.now() + DAY_MS).toISOString().slice(0, 10);

  await signInStaff(page, await createStaff("admin"));
  await page.goto("/admin/pickem/new");
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel(/^Slug/).fill(slug);
  await page.getByLabel("Empieza").fill(tomorrow);
  await page.getByLabel("Termina").fill(tomorrow);
  await page.getByLabel("Estructura").selectOption("league");
  await page.getByRole("button", { name: "Crear evento" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  const repository = pickemRepository();
  const event = (await repository.getEventBySlug(slug))!;
  const names = ["Nebula", "Halcones", "Turbo", "Aerial", "Sobrante"];
  for (const [index, team] of names.entries()) {
    await addPickemTeam(repository, {
      eventId: event.id,
      name: team,
      logoUrl: null,
      region: "EU",
      seed: index + 1,
      players: ["Uno", "Dos", "Tres"],
      tag: null,
    });
  }

  // Una sola tabla, con dos clasificados y sin playoffs
  await page.reload();
  await page.getByRole("button", { name: "Meter a los 5 equipos" }).click();
  await expect(page.getByRole("button", { name: "Rehacer la tabla" })).toBeVisible();
  // Quitar un equipo deshace la tabla, que se rellena con los que quedan
  await page
    .getByRole("row", { name: /Sobrante/ })
    .getByRole("button", { name: "Quitar" })
    .click();
  await page.getByRole("button", { name: "Meter a los 4 equipos" }).click();
  // Sin hora de cierre ni clasificados no se abre
  await page.getByRole("button", { name: "Abrir predicciones" }).click();
  await expect(page.getByText(/^Pon la hora de cierre/)).toBeVisible();
  await page.getByLabel("Cierre (hora peninsular)").fill(`${tomorrow}T18:00`);
  await page.getByLabel("Se clasifican").fill("2");
  await page.locator("#grupos").getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Playoffs" })).toHaveCount(0);
  await page.getByRole("button", { name: "Abrir predicciones" }).click();
  await expect(page.getByText("Los jugadores ya pueden predecir.")).toBeVisible();

  // El jugador sube a Halcones al primer puesto
  const player = await createPlayer(unique("Predictor"), { verified: false });
  const { error } = await serviceClient().from("pickem_profiles").insert({
    user_id: player.userId,
    accepted_terms_at: new Date().toISOString(),
    accepted_site_terms_at: new Date().toISOString(),
  });
  expect(error).toBeNull();
  const context = await browser.newContext({ baseURL });
  await signIn(context, player, baseURL!);
  const play = await context.newPage();
  await play.goto(`/es/predictions/play?event=${slug}`);
  await play.waitForFunction(() => !document.querySelector("astro-island[ssr]"));
  await play.getByRole("button", { name: "Subir Halcones" }).click();
  await expect(play.getByText("✓ Guardado", { exact: true })).toBeVisible();

  // Un cambio de última hora se guarda aunque se vaya de la página al momento
  await play.getByRole("button", { name: "Bajar Turbo" }).click();
  await play.getByRole("link", { name: "Ranking", exact: true }).click();
  await expect(play).toHaveURL(/ranking/);
  await play.goto(`/es/predictions/play?event=${slug}`);
  await expect(play.locator(".group-pick__item").nth(3)).toContainText("Turbo");
  await play.waitForFunction(() => !document.querySelector("astro-island[ssr]"));
  await play.getByRole("button", { name: "Subir Turbo" }).click();
  await expect(play.getByText("✓ Guardado", { exact: true })).toBeVisible();

  // Acaba tal cual salía: aciertan las cuatro zonas y dos posiciones exactas
  await page.reload();
  await page.getByRole("button", { name: "Guardar clasificación" }).click();
  await expect(page.getByRole("button", { name: "Corregir" })).toBeVisible();
  await play.goto(`/es/predictions/ranking?event=${slug}`);
  await expect(play.getByRole("listitem").filter({ hasText: player.name })).toContainText(
    /6\s*puntos/,
  );
  await context.close();
});
