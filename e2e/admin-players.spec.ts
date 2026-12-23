import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signInStaff } from "./support/admin-login";
import { requireLocalSupabase } from "./support/db-test";
import {
  createPlayer,
  createStaff,
  createSuperadmin,
  E2E_PLAYERS_SUPERADMIN_EMAIL,
  localSupabase,
  serviceClient,
  unique,
} from "./support/supabase";
import { createSoloTournament, createTeam } from "./support/tournaments";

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

test("an admin finds a player by MMR, leaves a note and bans them from tournaments", async ({
  page,
}) => {
  const client = serviceClient();
  const player = await createPlayer(unique("Vetable"));
  const { error } = await client
    .from("profile_ranks")
    .insert({ user_id: player.userId, playlist: "2v2", rank: "grand_champion_3", mmr: 1950 });
  expect(error).toBeNull();
  // Cambiar los rangos devuelve la verificación a pendiente
  await client.from("rank_reviews").update({ status: "verified" }).eq("user_id", player.userId);
  const team = await createTeam(player, unique("Equipo"), "VET");
  await client.from("team_members").upsert({ team_id: team.id, user_id: player.userId });
  const tournament = await createSoloTournament("registration");
  await signInStaff(page, await createStaff("admin"));

  // Por debajo del mínimo no sale; con su MMR, sí, y con su equipo
  await page.goto(`/admin/players?q=${encodeURIComponent(player.name)}`);
  await page.getByLabel("Modo").selectOption("2v2");
  await page.getByLabel("MMR mínimo").fill("1951");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByText("No hay jugadores con esos filtros.")).toBeVisible();
  await page.getByLabel("MMR mínimo").fill("1900");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByRole("row", { name: new RegExp(player.name) })).toContainText(
    `${team.name} · Capitán`,
  );
  await page.getByRole("link", { name: new RegExp(player.name) }).click();

  await page.getByLabel("Nueva nota").fill("Avisó tarde de que no venía.");
  await page.getByRole("button", { name: "Guardar nota" }).click();
  await expect(page.getByRole("region", { name: "Notas del staff" })).toContainText(
    "Avisó tarde de que no venía.",
  );

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Por qué se le veta (lo verá el jugador)").fill("No se presentó dos veces");
  await page.getByRole("button", { name: "Vetar", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Jugador vetado");
  await expect(page.locator(".player-head")).toContainText("Vetado");

  // La base de datos no le deja inscribirse hasta que se quita
  const asPlayer = createClient(localSupabase().url, localSupabase().anonKey, {
    auth: { persistSession: false },
  });
  await asPlayer.auth.signInWithPassword({ email: player.email, password: player.password });
  const signUp = () => asPlayer.rpc("register_tournament_solo", { p_slug: tournament.slug });
  expect((await signUp()).error?.message).toBe("player_banned");
  await page.getByRole("button", { name: "Quitar veto" }).click();
  await expect(page.getByRole("status")).toContainText("Veto quitado.");
  expect((await signUp()).error).toBeNull();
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
