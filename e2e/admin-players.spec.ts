import { expect, test } from "@playwright/test";
import { signInStaff } from "./support/admin-login";
import { requireLocalSupabase } from "./support/db-test";
import {
  createPlayer,
  createStaff,
  createSuperadmin,
  E2E_PLAYERS_SUPERADMIN_EMAIL,
  unique,
} from "./support/supabase";

requireLocalSupabase();

test("an admin reviews a player, fixes their MMR and rejects the verification", async ({
  page,
}) => {
  const player = await createPlayer(unique("Jugadora"), { verified: false });
  await signInStaff(page, await createStaff("admin"));

  // El admin lleva jugadores y competición, pero no el resumen ni las solicitudes
  await expect(page).toHaveURL(/\/admin\/alerts$/);
  const nav = page.getByRole("navigation", { name: "Panel" });
  await expect(nav.getByRole("link", { name: "Jugadores" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Resumen" })).toHaveCount(0);

  await nav.getByRole("link", { name: "Jugadores" }).click();
  await page.getByRole("searchbox", { name: "Buscar por nombre o id" }).fill(player.name);
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByText("1 jugador", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: new RegExp(player.name) }).click();
  await expect(page.getByRole("heading", { level: 1, name: player.name })).toBeVisible();

  // Solo el MMR: el rango sale de la tabla de cortes, y queda verificado por quien lo cambia
  await page.getByLabel("Rango 2v2").selectOption("");
  await page.getByLabel("MMR 2v2").fill("1500");
  await page.getByRole("button", { name: "Guardar rangos" }).click();
  await expect(page.getByRole("status")).toContainText("Rangos guardados.");
  await expect(page.getByLabel("MMR 2v2")).toHaveValue("1500");
  await expect(page.getByLabel("Rango 2v2")).not.toHaveValue("");
  await expect(page.locator(".player-head .player-status")).toHaveText("Verificado");

  // Rechazar pide un motivo
  await page.getByLabel("Nuevo estado").selectOption("rejected");
  await page.getByRole("button", { name: "Cambiar verificación" }).click();
  await expect(page.getByRole("alert")).toContainText("hace falta un motivo");
  await page.getByLabel("Nuevo estado").selectOption("rejected");
  await page.getByLabel(/^Motivo/).fill("El peak no coincide con el Tracker");
  await page.getByRole("button", { name: "Cambiar verificación" }).click();
  await expect(page.getByRole("status")).toContainText("Verificación rechazada");

  // Todo queda en el historial, y borrar la cuenta no es cosa del admin
  const log = page.getByRole("region", { name: "Cambios del staff" });
  await expect(log).toContainText("Cambió sus rangos y los dejó verificados");
  await expect(log).toContainText("Verificación: Verificado → Rechazado");
  await expect(log).toContainText("El peak no coincide con el Tracker");
  await expect(page.getByRole("button", { name: "Borrar cuenta" })).toHaveCount(0);
});

test("the superadmin deletes a player's account", async ({ page }) => {
  const player = await createPlayer(unique("Borrable"));
  await signInStaff(page, await createSuperadmin(E2E_PLAYERS_SUPERADMIN_EMAIL));

  await page.goto(`/admin/players?q=${encodeURIComponent(player.name)}`);
  await page.getByRole("link", { name: new RegExp(player.name) }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Borrar cuenta" }).click();

  await expect(page).toHaveURL(/\/admin\/players\?done=deleted$/);
  await expect(page.getByRole("status").first()).toContainText("Cuenta borrada.");
  await page.goto(`/admin/players?q=${encodeURIComponent(player.name)}`);
  await expect(page.getByText("No hay jugadores con esos filtros.")).toBeVisible();
});
