import { expect, test, type Browser, type Page } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import {
  createPlayer,
  createTournamentStaff,
  signIn,
  unique,
  type TestPlayer,
} from "./support/supabase";
import { createLiveSoloTournament, createSoloTournament } from "./support/tournaments";

requireLocalSupabase();

/** Una pestaña propia con la sesión del jugador, como si fuera otro ordenador. */
async function pageOf(browser: Browser, player: TestPlayer, baseURL: string): Promise<Page> {
  const context = await browser.newContext({ baseURL });
  await signIn(context, player, baseURL);
  return context.newPage();
}

/** Pone el marcador partida a partida desde el diálogo del resultado. */
async function reportResult(
  page: Page,
  games: readonly { player: TestPlayer; goals: number; rival: TestPlayer; rivalGoals: number }[],
) {
  await page.getByRole("button", { name: "Poner resultado" }).click();
  const dialog = page.getByRole("dialog");
  for (const [index, { player, goals, rival, rivalGoals }] of games.entries()) {
    const n = index + 1;
    await dialog.getByLabel(`Goles de ${player.name} en la partida ${n}`).fill(String(goals));
    await dialog.getByLabel(`Goles de ${rival.name} en la partida ${n}`).fill(String(rivalGoals));
  }
  await dialog.getByRole("button", { name: "Enviar resultado" }).click();
}

test.describe("tournament registration", () => {
  test("a verified player signs up and then checks in", async ({ browser, baseURL }) => {
    const player = await createPlayer(unique("Ana"));
    const tournament = await createSoloTournament("registration");
    const page = await pageOf(browser, player, baseURL!);

    await page.goto(`/es/tournaments/${tournament.slug}`);
    await page.getByRole("button", { name: "Inscribirme" }).click();
    await expect(page.getByText("Inscripción confirmada: estáis dentro.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tu inscripción" })).toBeVisible();
  });

  test("a player without verified ranks is told how to fix it", async ({ browser, baseURL }) => {
    const player = await createPlayer(unique("Sin verificar"), { verified: false });
    const tournament = await createSoloTournament("registration");
    const page = await pageOf(browser, player, baseURL!);

    await page.goto(`/es/tournaments/${tournament.slug}`);
    await page.getByRole("button", { name: "Inscribirme" }).click();
    await expect(page.getByText(/tienen que tener sus rangos verificados/)).toBeVisible();
  });

  test("asks visitors to sign in before signing up", async ({ page }) => {
    const tournament = await createSoloTournament("registration");

    await page.goto(`/es/tournaments/${tournament.slug}`);
    await expect(page.getByText("Entra con tu cuenta para inscribirte.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Inscribirme" })).toHaveCount(0);
  });
});

test.describe("match day", () => {
  test("both players get ready, report and confirm the result", async ({ browser, baseURL }) => {
    const [ana, bea] = await Promise.all([
      createPlayer(unique("Ana")),
      createPlayer(unique("Bea")),
    ]);
    const { tournament } = await createLiveSoloTournament([ana, bea]);
    const path = `/es/tournaments/${tournament.slug}/m/1`;
    const [anaPage, beaPage] = await Promise.all([
      pageOf(browser, ana, baseURL!),
      pageOf(browser, bea, baseURL!),
    ]);

    await anaPage.goto(path);
    await anaPage.getByRole("button", { name: "Estamos listos" }).click();
    await expect(anaPage.getByText("Anotado: estáis listos.")).toBeVisible();

    await beaPage.goto(path);
    await beaPage.getByRole("button", { name: "Estamos listos" }).click();
    await expect(beaPage.getByText("Los dos equipos están listos. ¡A jugar!")).toBeVisible();

    await anaPage.reload();
    await reportResult(anaPage, [
      { player: ana, goals: 3, rival: bea, rivalGoals: 1 },
      { player: ana, goals: 2, rival: bea, rivalGoals: 0 },
    ]);
    await expect(
      anaPage.getByText("Resultado enviado. Falta que el rival lo confirme."),
    ).toBeVisible();

    await beaPage.reload();
    await expect(beaPage.getByText(/El rival ha puesto/)).toBeVisible();
    await beaPage.getByRole("button", { name: "Es correcto", exact: true }).click();
    await expect(beaPage.getByText("Resultado confirmado. ¡Buen partido!")).toBeVisible();

    // Cualquiera ve el resultado y las partidas, sin sesión
    const visitor = await browser.newPage({ baseURL });
    await visitor.goto(path);
    await expect(visitor.locator(".match-versus__score")).toHaveText(/2\s*-\s*0|0\s*-\s*2/);
    await expect(visitor.getByRole("list", { name: "Marcador de cada partida" })).toContainText(
      "3-1",
    );
  });

  test("different results are flagged to both players", async ({ browser, baseURL }) => {
    const [ana, bea] = await Promise.all([
      createPlayer(unique("Ana")),
      createPlayer(unique("Bea")),
    ]);
    const { tournament } = await createLiveSoloTournament([ana, bea]);
    const path = `/es/tournaments/${tournament.slug}/m/1`;
    const [anaPage, beaPage] = await Promise.all([
      pageOf(browser, ana, baseURL!),
      pageOf(browser, bea, baseURL!),
    ]);

    await anaPage.goto(path);
    await reportResult(anaPage, [
      { player: ana, goals: 2, rival: bea, rivalGoals: 1 },
      { player: ana, goals: 1, rival: bea, rivalGoals: 0 },
    ]);
    await expect(anaPage.getByText(/Falta que el rival lo confirme/).first()).toBeVisible();
    await beaPage.goto(path);
    await beaPage.getByRole("button", { name: "No es correcto" }).click();
    const dialog = beaPage.getByRole("dialog");
    for (const n of [1, 2]) {
      await dialog.getByLabel(`Goles de ${bea.name} en la partida ${n}`).fill("4");
      await dialog.getByLabel(`Goles de ${ana.name} en la partida ${n}`).fill("0");
    }
    await dialog.getByRole("button", { name: "Enviar resultado" }).click();

    await expect(beaPage.getByText(/no coincide con el del rival/)).toBeVisible();
    await anaPage.reload();
    await expect(anaPage.getByText(/Los resultados no coinciden/)).toBeVisible();
  });

  test("a player's call reaches the staff alerts panel", async ({ browser, baseURL }) => {
    const [ana, bea] = await Promise.all([
      createPlayer(unique("Ana")),
      createPlayer(unique("Bea")),
    ]);
    const { tournament } = await createLiveSoloTournament([ana, bea]);
    const page = await pageOf(browser, ana, baseURL!);

    await page.goto(`/es/tournaments/${tournament.slug}/m/1`);
    await page.getByRole("button", { name: "Llamar a un admin" }).click();
    await page.getByLabel("¿Qué pasa?").selectOption({ label: "El rival no aparece" });
    await page.getByLabel(/Cuéntalo en pocas palabras/).fill("No entra en la sala");
    await page.getByRole("button", { name: "Llamar", exact: true }).click();

    await expect(page.getByText("Hemos avisado a los admins.")).toBeVisible();
    await expect(
      page.getByText("Habéis llamado a un admin. Lo verá en cuanto pueda."),
    ).toBeVisible();

    // El staff de torneos lo ve en su portada del panel, con el mensaje y el enlace al partido
    const staff = await createTournamentStaff();
    const admin = await browser.newPage({ baseURL });
    await admin.goto("/admin/login");
    await admin.getByLabel("Correo").fill(staff.email);
    await admin.getByLabel("Contraseña").fill(staff.password);
    await admin.getByRole("button", { name: "Entrar" }).click();
    await expect(admin).toHaveURL(/\/admin\/alerts$/);

    const card = admin.locator(".alert-card", { hasText: `${ana.name} pide un admin` });
    await expect(card).toContainText("Llamada");
    await expect(card).toContainText("«No entra en la sala»");
    await card.getByRole("link", { name: "Atender" }).click();
    await expect(admin).toHaveURL(new RegExp(`/admin/tournaments/${tournament.slug}#partido-`));
  });
});
