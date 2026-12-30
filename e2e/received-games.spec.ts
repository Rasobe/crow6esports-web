import { expect, test, type Page } from "@playwright/test";
import { signInStaff } from "./support/admin-login";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, createTournamentStaff, unique, type TestPlayer } from "./support/supabase";
import { createLiveSoloTournament } from "./support/tournaments";

requireLocalSupabase();

const FEED = "/api/tournaments/game-feed";

const gamePlayer = (side: string, name: string, goals: number, saves: number) => ({
  side,
  name,
  account: `Epic|${name}|0`,
  score: goals * 100 + saves * 50,
  goals,
  assists: 0,
  saves,
  shots: goals + 1,
  demos: 0,
});

/** Una partida como la manda el PC que retransmite: gana el azul 3-1. */
const playedGame = (guid: string, blue: string, orange: string) => ({
  guid,
  teamNames: { blue: "", orange: "" },
  goals: { blue: 3, orange: 1 },
  winner: "blue",
  isOvertime: false,
  players: [gamePlayer("blue", blue, 3, 1), gamePlayer("orange", orange, 1, 6)],
});

async function openDesk(page: Page, slug: string) {
  await page.goto(`/admin/tournaments/${slug}/live`);
  await page.waitForFunction(() => customElements.get("broadcast-desk"));
}

async function createKey(page: Page): Promise<string> {
  await page.getByText("Resultados automáticos").click();
  await page.getByRole("button", { name: "Crear la clave" }).click();
  const box = page.locator("[data-new-key]");
  await expect(box).toBeVisible();
  const key = (await box.locator("code").textContent())!.trim();
  expect(key).toMatch(/^crow6_[A-Za-z0-9]{32}$/);
  // Mientras acaba una acción, la mesa no acepta otra
  await expect(page.locator("broadcast-desk")).not.toHaveAttribute("aria-busy");
  return key;
}

const send = (page: Page, key: string, data: object) =>
  page.request.post(FEED, { data, headers: { authorization: `Bearer ${key}` } });

test.describe.serial("games received from the streaming PC", () => {
  let ana: TestPlayer;
  let bea: TestPlayer;
  test.beforeAll(async () => {
    ana = await createPlayer(unique("Ana"));
    bea = await createPlayer(unique("Bea"));
  });

  test("a game counts once the staff confirms it, and undoing brings it back", async ({
    browser,
    baseURL,
  }) => {
    const { tournament } = await createLiveSoloTournament([ana, bea]);
    const admin = await browser.newPage({ baseURL });
    await signInStaff(admin, await createTournamentStaff());
    await openDesk(admin, tournament.slug);
    const key = await createKey(admin);
    const feed = admin.locator("[data-desk-region='feed']");
    await expect(feed).toContainText("Esperando al PC");

    const game = playedGame("G1", ana.name, bea.name);
    expect(await (await send(admin, key, game)).json()).toMatchObject({ outcome: "created" });
    // Reintentar el envío no la cuenta dos veces
    expect(await (await send(admin, key, game)).json()).toMatchObject({ outcome: "duplicate" });

    // Llega sola, sin recargar la mesa
    const inbox = admin.locator("[data-desk-region='inbox']");
    await expect(inbox.getByText("Equipos y jugadores reconocidos.")).toBeVisible({
      timeout: 15_000,
    });
    await expect(feed).toContainText("PC conectado");
    // La clave sigue a la vista: el servidor no la puede volver a dar
    await expect(admin.locator("[data-new-key] code")).toHaveText(key);

    const viewer = await browser.newPage({ baseURL });
    await viewer.goto(`/es/tournaments/${tournament.slug}`);
    await expect(viewer.getByRole("link", { name: "Estadísticas" })).toHaveCount(0);

    await admin.keyboard.press("c");
    await expect(admin.locator(".toast", { hasText: "Partida confirmada." })).toBeVisible();
    await expect(inbox.getByText("Partida recibida")).toHaveCount(0);
    const scores = admin.locator("[data-desk-region='stage'] .desk__team-score");
    await expect(scores.filter({ hasText: "1" })).toHaveCount(1);

    await viewer.reload();
    await viewer.getByRole("link", { name: "Estadísticas" }).click();
    const stats = viewer.locator(".tournament-stats");
    await expect(stats.locator("[data-stat='goals']")).toContainText(ana.name);
    await expect(stats.locator("[data-stat='saves']")).toContainText(bea.name);
    // El MVP es por puntos: Bea pierde, pero con sus seis paradas hace 400 y Ana, 350
    await expect(stats.locator("[data-stat='mvp']")).toContainText(bea.name);

    await admin.keyboard.press("z");
    await expect(scores.filter({ hasText: "1" })).toHaveCount(0);
    await expect(inbox.getByText("Partida recibida")).toBeVisible();

    await inbox.getByRole("button", { name: "Descartar" }).click();
    await expect(inbox.getByText("Partida recibida")).toHaveCount(0);
    await inbox.getByText("Partidas revisadas").click();
    await inbox.getByRole("button", { name: "Revisar otra vez" }).click();
    await expect(inbox.getByText("Partida recibida")).toBeVisible();
  });

  test("a game noted by hand only gets its data, and a wrong key gets nothing", async ({
    browser,
    baseURL,
  }) => {
    const { tournament } = await createLiveSoloTournament([ana, bea]);
    const admin = await browser.newPage({ baseURL });
    await signInStaff(admin, await createTournamentStaff());
    await openDesk(admin, tournament.slug);
    const key = await createKey(admin);
    const stage = admin.locator("[data-desk-region='stage']");
    const winner = stage.locator(".desk__team", { hasText: ana.name });
    await winner.getByRole("button", { name: /Partida para/ }).click();
    await expect(winner.locator(".desk__team-score")).toHaveText("1");

    // Con otro nombre en el juego, hay que decir quién es
    await send(admin, key, playedGame("G2", "zzzz", bea.name));
    const inbox = admin.locator("[data-desk-region='inbox']");
    const who = inbox.getByLabel("Quién es zzzz en la web");
    await expect(who).toHaveValue("", { timeout: 15_000 });
    await who.selectOption({ label: ana.name });
    // Al repintarse la mesa no se pierde lo elegido
    await admin.waitForTimeout(6_000);
    await expect(who).not.toHaveValue("");
    await inbox.getByRole("button", { name: "Es esa: solo los datos" }).click();
    await expect(admin.locator(".toast", { hasText: "Datos guardados." })).toBeVisible();
    await expect(winner.locator(".desk__team-score")).toHaveText("1");

    // La cuenta ya se conoce: la siguiente se reconoce sola
    await send(admin, key, playedGame("G3", "zzzz", bea.name));
    await expect(inbox.getByText("Equipos y jugadores reconocidos.")).toBeVisible({
      timeout: 15_000,
    });

    await admin.getByRole("button", { name: "Desconectar" }).click();
    await expect(admin.locator("[data-desk-region='feed']")).toContainText("Sin configurar");
    await expect(admin.locator("[data-new-key]")).toBeHidden();
    expect((await send(admin, key, playedGame("G4", "a", "b"))).status()).toBe(401);
  });

  test("the OBS scoreboard follows the series on air", async ({ browser, baseURL }) => {
    const { tournament } = await createLiveSoloTournament([ana, bea]);
    const admin = await browser.newPage({ baseURL });
    await signInStaff(admin, await createTournamentStaff());
    await openDesk(admin, tournament.slug);
    const key = await createKey(admin);
    const ask = async (players: object[] = []) => {
      const response = await admin.request.post("/api/tournaments/on-air", {
        data: { players },
        headers: { authorization: `Bearer ${key}` },
      });
      expect(response.ok()).toBe(true);
      return response.json();
    };
    expect(await ask()).toMatchObject({ tournament: tournament.name, series: null });

    await admin
      .getByRole("button", { name: /en antena/i })
      .first()
      .click();
    await expect.poll(async () => (await ask()).series).toMatchObject({ bestOf: 3 });
    const { series } = await ask();
    expect([series.a.name, series.b.name].sort()).toEqual([ana.name, bea.name].sort());
    expect(series.round).not.toBe("");

    const playing = (blue: string, orange: string) => [
      { side: "blue", name: blue, account: null },
      { side: "orange", name: orange, account: null },
    ];
    expect((await ask(playing(series.a.name, series.b.name))).blueSlot).toBe("a");
    expect((await ask(playing(series.b.name, series.a.name))).blueSlot).toBe("b");
    expect((await ask(playing("zzzz", "yyyy"))).blueSlot).toBeNull();
  });
});
