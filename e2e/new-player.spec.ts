import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, serviceClient, signIn, unique } from "./support/supabase";

requireLocalSupabase();
// Comparten torneo
test.describe.configure({ mode: "serial" });

const slug = `copa-e2e-${randomUUID().slice(0, 8)}`;
const TOURNAMENT = `/es/tournaments/${slug}`;
const DAY = 24 * 60 * 60 * 1000;

test.beforeAll(async () => {
  const { error } = await serviceClient()
    .from("tournaments")
    .insert({
      slug,
      name: unique("Copa E2E"),
      mode: "2v2",
      format: "single_elim",
      capacity: 8,
      is_private: false,
      status: "registration",
      starts_at: new Date(Date.now() + 10 * DAY).toISOString(),
      registration_closes_at: new Date(Date.now() + 8 * DAY).toISOString(),
      best_of_upper: 3,
      best_of_lower: 3,
      best_of_final: 3,
      grand_final_reset: false,
    });
  if (error) throw new Error(`tournaments: ${error.message}`);
});

test.afterAll(async () => {
  await serviceClient().from("tournaments").delete().eq("slug", slug);
});

interface Visitor {
  name: string;
  page: Page;
}

async function enter(
  browser: Browser,
  baseURL: string,
  name: string,
  options: { verified?: boolean; hasProfile?: boolean } = {},
): Promise<Visitor> {
  const player = await createPlayer(unique(name), { verified: options.verified });
  if (options.hasProfile === false) {
    await serviceClient().from("profiles").delete().eq("user_id", player.userId);
  }
  const context = await browser.newContext({ baseURL });
  await signIn(context, player, baseURL);
  return { name: player.name, page: await context.newPage() };
}

async function createProfile(page: Page, name: string) {
  await expect(page.getByLabel(/^Nombre de jugador/)).toHaveValue(name);
  await page.getByLabel(/Acepto las bases/).check();
  await page.getByLabel("Tengo 14 años o más.").check();
  await page.getByRole("button", { name: "Crear mi perfil" }).click();
}

async function createTeam(page: Page, name: string): Promise<string> {
  await page.goto("/es/account/teams");
  await page.getByLabel("Nombre del equipo").fill(name);
  await page.getByRole("textbox", { name: "Tag", exact: true }).fill("CRW");
  await page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(page.getByText("Equipo creado.")).toBeVisible();
  const invite = await page.locator("[data-copy-link]").getAttribute("data-copy-link");
  return new URL(invite!).pathname;
}

const roleOf = (page: Page, name: string, role: string) =>
  page.getByRole("group", { name }).getByRole("radio", { name: role, exact: true });

test("a new player creates the profile without leaving the page", async ({ browser, baseURL }) => {
  const { page, name } = await enter(browser, baseURL!, "Nuevo", { hasProfile: false });
  await page.goto(TOURNAMENT);
  await createProfile(page, name);
  await expect(page).toHaveURL(new RegExp(`${TOURNAMENT}$`));
  await expect(page.getByRole("link", { name: "Crear equipo" })).toBeVisible();
  await page.context().close();
});

test("the team registers with its ranks in sight and nothing is lost on errors", async ({
  browser,
  baseURL,
}) => {
  const captain = await enter(browser, baseURL!, "Capi");
  const rookie = await enter(browser, baseURL!, "Novato", { hasProfile: false, verified: false });
  const mate = await enter(browser, baseURL!, "Dani");
  const teamName = unique("Lobos");
  const invite = await createTeam(captain.page, teamName);

  // La invitación sigue abierta tras crear el perfil
  await rookie.page.goto(invite);
  await createProfile(rookie.page, rookie.name);
  await expect(rookie.page).toHaveURL(new RegExp(`${invite}$`));
  for (const { page } of [rookie, mate]) {
    await page.goto(invite);
    await page.getByRole("button", { name: /Unirme/ }).click();
    await expect(page.getByText("Ya estás en el equipo.")).toBeVisible();
  }

  // Un nombre cogido no obliga a escribirlo todo otra vez
  await mate.page.goto("/es/account/teams");
  await mate.page.getByLabel("Nombre del equipo").fill(teamName);
  await mate.page.getByRole("textbox", { name: "Tag", exact: true }).fill("DAN");
  await mate.page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(mate.page.getByText("Ya hay un equipo con ese nombre.")).toBeVisible();
  await expect(mate.page.getByLabel("Nombre del equipo")).toHaveValue(teamName);

  // Quien no gestiona el equipo sabe quién lo inscribe
  await mate.page.goto(TOURNAMENT);
  await expect(
    mate.page.getByText(`Estás en ${teamName}. Lo inscribe ${captain.name}.`),
  ).toBeVisible();
  await expect(mate.page.getByRole("link", { name: "Crear equipo" })).toHaveCount(0);

  const { page } = captain;
  await page.goto(TOURNAMENT);
  await page.getByText("Inscribir equipo", { exact: true }).click();
  await expect(page.getByRole("group", { name: rookie.name })).toContainText("Sin rangos");
  await expect(page.getByRole("group", { name: mate.name })).toContainText("Verificado");
  await roleOf(page, captain.name, "Suplente").check();
  await roleOf(page, rookie.name, "Titular").check();
  await roleOf(page, mate.name, "Titular").check();
  await page.getByRole("button", { name: `Inscribir a ${teamName}` }).click();
  await expect(page.getByText(/tener sus rangos verificados/)).toBeVisible();
  await expect(roleOf(page, captain.name, "Suplente")).toBeChecked();
  await expect(roleOf(page, rookie.name, "Titular")).toBeChecked();
  await expect(roleOf(page, mate.name, "Titular")).toBeChecked();

  await roleOf(page, rookie.name, "No juega").check();
  await roleOf(page, captain.name, "Titular").check();
  await page.getByRole("button", { name: `Inscribir a ${teamName}` }).click();
  await expect(page.getByText("Inscripción confirmada")).toBeVisible();

  await page.getByRole("button", { name: "Avisarme" }).click();
  await expect(page.getByText("Listo: te avisaremos por correo.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Avisarme" })).toHaveCount(0);

  await serviceClient().from("tournaments").update({ status: "check_in" }).eq("slug", slug);
  await mate.page.goto(TOURNAMENT);
  await expect(mate.page.getByText(`Falta el check-in. Lo hace ${captain.name}.`)).toBeVisible();

  for (const visitor of [captain, rookie, mate]) await visitor.page.context().close();
});
