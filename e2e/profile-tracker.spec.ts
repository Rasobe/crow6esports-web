import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, serviceClient, signIn, unique } from "./support/supabase";

requireLocalSupabase();

const BASE = "https://rocketleague.tracker.network/rocket-league/profile";

test("the player confirms the profile found by nick before declaring peaks", async ({
  browser,
  baseURL,
}) => {
  const player = await createPlayer(unique("Zurdo"));
  const context = await browser.newContext({ baseURL });
  await signIn(context, player, baseURL!);
  const page = await context.newPage();
  await page.goto("/es/account");

  const peak = page.getByLabel("MMR del peak en 2v2");
  const save = page.getByRole("button", { name: "Guardar", exact: true });
  const confirm = page.getByRole("button", { name: "Sí, soy yo" });
  await expect(save).toBeDisabled();
  await expect(peak).toBeDisabled();
  await expect(confirm).toBeHidden();

  await page.getByLabel("Xbox").check();
  await page.getByLabel("Nick exacto").fill("Ana Gol");
  await expect(page.getByRole("link", { name: "Abrir mi RL Tracker" })).toHaveAttribute(
    "href",
    `${BASE}/xbl/Ana%20Gol`,
  );
  await expect(peak).toBeDisabled();
  // Sin abrir el enlace no puede saber si es su perfil
  await expect(confirm).toBeDisabled();
  await page.getByRole("link", { name: "Abrir mi RL Tracker" }).click();
  await confirm.click();
  await peak.fill("1435");
  await save.click();
  await expect(page.getByText("Perfil guardado.")).toBeVisible();

  const { data } = await serviceClient()
    .from("profiles")
    .select("tracker_url, profile_ranks(playlist, mmr)")
    .eq("user_id", player.userId)
    .single();
  expect(data).toEqual({
    tracker_url: `${BASE}/xbl/Ana%20Gol`,
    profile_ranks: [{ playlist: "2v2", mmr: 1435 }],
  });

  // Guardado: ya no pide confirmar, salvo que cambie de cuenta
  await expect(page.getByLabel("Xbox")).toBeChecked();
  await expect(page.getByLabel("Nick exacto")).toHaveValue("Ana Gol");
  await expect(confirm).toBeHidden();
  await expect(save).toBeEnabled();
  await page.getByLabel("PlayStation").check();
  await expect(confirm).toBeVisible();
  await expect(save).toBeDisabled();
  await context.close();
});

test("a pasted profile link fills in the platform and the nick", async ({ browser, baseURL }) => {
  const player = await createPlayer(unique("Vapor"));
  const context = await browser.newContext({ baseURL });
  await signIn(context, player, baseURL!);
  const page = await context.newPage();
  await page.goto("/es/account");
  await expect(page.getByRole("button", { name: "Guardar", exact: true })).toBeDisabled();

  await page
    .getByLabel("Nick exacto")
    .fill("https://steamcommunity.com/profiles/76561198000000001/");
  await expect(page.getByRole("radio", { name: "Steam" })).toBeChecked();
  await expect(page.getByLabel("ID de Steam")).toHaveValue("76561198000000001");
  await expect(page.getByRole("link", { name: "Abrir mi RL Tracker" })).toHaveAttribute(
    "href",
    `${BASE}/steam/76561198000000001`,
  );

  // Con el nick de Steam no se llega a ningún perfil
  await page.getByLabel("ID de Steam").fill("Vapor");
  await expect(page.getByRole("link", { name: "Abrir mi RL Tracker" })).toBeHidden();
  await expect(page.getByText("hace falta el número de 17 cifras, no el nick")).toBeVisible();
  await context.close();
});
