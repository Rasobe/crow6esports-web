import { expect, test } from "@playwright/test";
import { signInStaff } from "./support/admin-login";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, createTournamentStaff, unique } from "./support/supabase";
import { createLiveSoloTournament } from "./support/tournaments";

requireLocalSupabase();

test.describe.serial("broadcast desk", () => {
  test("the staff runs a series game by game and OBS follows it", async ({ browser, baseURL }) => {
    const ana = await createPlayer(unique("Ana"));
    const bea = await createPlayer(unique("Bea"));
    const { tournament } = await createLiveSoloTournament([ana, bea]);
    const staff = await createTournamentStaff();
    const admin = await browser.newPage({ baseURL });
    await signInStaff(admin, staff);

    await admin.goto(`/admin/tournaments/${tournament.slug}`);
    await admin.getByRole("link", { name: "Abrir la mesa de realización" }).click();
    await expect(admin).toHaveURL(new RegExp(`/admin/tournaments/${tournament.slug}/live$`));

    const stage = admin.locator("[data-desk-region='stage']");
    await expect(stage.getByText("Vista previa")).toBeVisible();
    await stage.getByRole("button", { name: /Poner en antena/ }).click();
    await expect(stage.getByText("En antena", { exact: true })).toBeVisible();

    const obs = await browser.newPage({ baseURL });
    await obs.goto(`/es/tournaments/${tournament.slug}/scorebug`);
    const scorebug = obs.locator(".scorebug");
    await expect(scorebug).toContainText("A punto de empezar");

    await admin.waitForFunction(() => customElements.get("broadcast-desk"));
    const left = stage.locator(".desk__team--left");
    const right = stage.locator(".desk__team--right");
    await left.getByRole("button", { name: /Partida para/ }).click();
    await expect(left.locator(".desk__team-score")).toHaveText("1");

    // Atajos: L da la partida a la derecha, Z la deshace
    await admin.keyboard.press("l");
    await expect(right.locator(".desk__team-score")).toHaveText("1");
    await admin.keyboard.press("z");
    await expect(right.locator(".desk__team-score")).toHaveText("0");

    await expect(scorebug).toContainText("Partida 2");
    await expect(obs.locator(".scorebug__side--left .scorebug__win.is-won")).toHaveCount(1);

    await admin.keyboard.press("a");
    await expect(left.locator(".desk__team-score")).toHaveText("2");
    await expect(stage.getByRole("button", { name: /Partida para/ }).first()).toBeDisabled();

    // Escondido en OBS sin tocar nada allí
    await admin.getByRole("button", { name: /Esconder el marcador/ }).click();
    await expect(scorebug).toHaveClass(/is-hidden/);
    await admin.getByRole("button", { name: /Enseñar el marcador/ }).click();
    await expect(scorebug).not.toHaveClass(/is-hidden/);

    await stage.getByRole("button", { name: /Cerrar la serie (2-0|0-2)/ }).click();
    const closedToast = admin.locator(".toast", {
      hasText: "Serie cerrada. El cuadro ya ha avanzado.",
    });
    await expect(closedToast).toBeVisible();
    await expect(admin).not.toHaveURL(/saved=/);
    await expect(admin.locator("[data-queue='finished'] .desk__series")).toHaveCount(1);
    await expect(scorebug).toContainText("Final");
    // El de éxito se quita solo
    await expect(closedToast).toHaveCount(0, { timeout: 10_000 });

    const viewer = await browser.newPage({ baseURL });
    await viewer.goto(`/es/tournaments/${tournament.slug}/m/1`);
    await expect(viewer.locator(".match-page__status")).toHaveText("Terminado");
  });

  test("the public bracket marks the series being played", async ({ browser, baseURL }) => {
    const ana = await createPlayer(unique("Ana"));
    const bea = await createPlayer(unique("Bea"));
    const { tournament } = await createLiveSoloTournament([ana, bea]);
    const staff = await createTournamentStaff();
    const admin = await browser.newPage({ baseURL });
    await signInStaff(admin, staff);
    await admin.goto(`/admin/tournaments/${tournament.slug}/live`);
    await admin.getByText("Guía de OBS").click();
    const guide = admin.locator(".desk__links");
    const nextScene = `/tournaments/${tournament.slug}/scene/next`;
    await admin.waitForFunction(
      () => customElements.get("broadcast-desk") && customElements.get("obs-links"),
    );
    await expect(guide.locator(`[data-copy-link$="${nextScene}"]`)).toBeVisible();
    await guide.getByRole("radio", { name: "Vertical" }).check();
    await expect(guide.locator(`[data-copy-link$="${nextScene}?layout=vertical"]`)).toBeVisible();
    await guide.getByRole("radio", { name: "Sin fondo (transparente)" }).check();
    await expect(guide.locator(`a[href$="${nextScene}?layout=vertical&bare"]`)).toBeVisible();
    // El cuadro solo existe en horizontal y ya es transparente
    await expect(guide.locator('[data-copy-link$="/overlay"]')).toBeVisible();

    // Los atajos de la mesa siguen funcionando después de tocar un interruptor
    await admin.keyboard.press("a");
    await expect(admin.locator(".desk__team--left .desk__team-score")).toHaveText("1");

    // Un error no se apila al repetirlo y se queda hasta que se cierra
    await admin.route("**/api/admin/tournaments/broadcast/**", (route) => route.abort());
    const errorToast = admin.getByRole("alert").filter({ hasText: "Sin conexión" });
    await admin.keyboard.press("z");
    await expect(errorToast).toBeVisible();
    await admin.keyboard.press("z");
    await expect(errorToast).toHaveCount(1);
    await admin.getByRole("button", { name: "Cerrar aviso" }).click();
    await expect(errorToast).toHaveCount(0);

    const viewer = await browser.newPage({ baseURL });
    await viewer.goto(`/es/tournaments/${tournament.slug}/m/1`);
    await expect(viewer.locator(".match-page__status")).toHaveText("En juego");
    await viewer.goto(`/es/tournaments/${tournament.slug}`);
    await expect(viewer.locator(".match-card--live")).toContainText("En directo");
  });
});
