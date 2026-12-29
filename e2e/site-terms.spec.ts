import { expect, test, type Browser } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, serviceClient, signIn, unique } from "./support/supabase";

requireLocalSupabase();

const FIRST_TERMS = "2026-12-10T10:00:00+00:00";

/** Una cuenta de antes de las bases de la web, con las de las predicciones aceptadas. */
async function enterWithOldAccount(browser: Browser, baseURL: string) {
  const player = await createPlayer(unique("Veterano"));
  const { error } = await serviceClient()
    .from("pickem_profiles")
    .insert({ user_id: player.userId, accepted_terms_at: FIRST_TERMS });
  expect(error).toBeNull();
  const context = await browser.newContext({ baseURL });
  await signIn(context, player, baseURL);
  return { player, page: await context.newPage() };
}

const consentOf = async (userId: string) =>
  (await serviceClient().from("pickem_profiles").select("*").eq("user_id", userId).single()).data;

test("an older account accepts the site terms once and keeps its data", async ({
  browser,
  baseURL,
}) => {
  const { player, page } = await enterWithOldAccount(browser, baseURL!);
  await page.goto("/es/team");
  const prompt = page.getByRole("dialog", { name: "Tenemos bases nuevas" });
  await prompt.getByRole("button", { name: "Acepto las bases" }).click();
  await expect(page.getByText("Bases aceptadas. ¡Gracias!")).toBeVisible();
  await expect(prompt).toBeHidden();

  const consent = await consentOf(player.userId);
  expect(consent.accepted_site_terms_at).not.toBeNull();
  expect(new Date(consent.accepted_terms_at)).toEqual(new Date(FIRST_TERMS));
  const { count } = await serviceClient()
    .from("profile_ranks")
    .select("*", { count: "exact", head: true })
    .eq("user_id", player.userId);
  expect(count).toBe(1);

  const session = page.waitForResponse("**/api/players/session");
  await page.goto("/es/account");
  expect(await (await session).json()).toMatchObject({ signedIn: true, needsSiteTerms: false });
  await expect(prompt).toBeHidden();
  await page.context().close();
});

test("the terms can be read first, and saying not now does not lock the account", async ({
  browser,
  baseURL,
}) => {
  const { player, page } = await enterWithOldAccount(browser, baseURL!);
  const prompt = page.getByRole("dialog", { name: "Tenemos bases nuevas" });
  const session = page.waitForResponse("**/api/players/session");
  await page.goto("/es/terms");
  await session;
  await expect(prompt).toHaveCount(0);

  await page.goto("/es/account/teams");
  await prompt.getByRole("button", { name: "Ahora no" }).click();
  await expect(prompt).toBeHidden();
  await page.goto("/es/account");
  await expect(page.getByRole("heading", { name: "Editar perfil" })).toBeVisible();
  await expect(prompt).toBeHidden();
  expect((await consentOf(player.userId)).accepted_site_terms_at).toBeNull();
  await page.context().close();
});

test("a new account accepts them when it is created and is not asked again", async ({
  browser,
  baseURL,
}) => {
  const player = await createPlayer(unique("Nuevo"));
  await serviceClient().from("profiles").delete().eq("user_id", player.userId);
  const context = await browser.newContext({ baseURL });
  await signIn(context, player, baseURL!);
  const page = await context.newPage();
  await page.goto("/es/account/teams");
  await expect(page.getByRole("link", { name: "bases de la web", exact: true })).toHaveAttribute(
    "href",
    "/es/terms",
  );
  await page.getByLabel(/Acepto las bases/).check();
  await page.getByLabel("Tengo 14 años o más.").check();
  await page.getByRole("button", { name: "Crear mi perfil" }).click();
  await expect(page.getByLabel("Nombre del equipo")).toBeVisible();
  expect((await consentOf(player.userId)).accepted_site_terms_at).not.toBeNull();
  await context.close();
});
