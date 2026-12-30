import { expect, test, type Page } from "@playwright/test";
import { fakeReplay } from "../src/domain/tournaments/replay-header.fixtures";
import { requireLocalSupabase } from "./support/db-test";
import { signInStaff } from "./support/admin-login";
import {
  createPlayer,
  createTournamentStaff,
  serviceClient,
  signIn,
  unique,
} from "./support/supabase";
import { createFinishedSoloTournament, createLiveSoloTournament } from "./support/tournaments";

requireLocalSupabase();

const MINUTE = 60_000;

/** Una partida que gana el azul 3-1, con otros puntos en cada una y todo lo que pesa una repetición de verdad detrás. */
function replayFile(name: string, blue: string, orange: string, minutes: number) {
  const header = fakeReplay({
    guid: `${name}-${blue}`,
    startedAt: new Date(Date.now() + minutes * MINUTE),
    blue: 3,
    orange: 1,
    players: [
      { name: blue, team: 0, goals: 3, shots: 5, score: 620 + minutes },
      { name: orange, team: 1, goals: 1, saves: 6, score: 480 },
    ],
  });
  const buffer = Buffer.concat([header, Buffer.alloc(2 * 1024 * 1024)]);
  return { name: `${name}.replay`, mimeType: "application/octet-stream", buffer };
}

async function upload(page: Page, files: ReturnType<typeof replayFile>[]) {
  await page.locator(".game-replays input[type=file]").setInputFiles(files);
  await page.getByRole("button", { name: /Confirmar y enviar/ }).click();
}

test("a player uploads the replays and they count in the stats and for the casters", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const ana = await createPlayer(unique("Ana"));
  const bea = await createPlayer(unique("Bea"));
  const tournament = await createFinishedSoloTournament([ana, bea]);
  const path = `/es/tournaments/${tournament.slug}`;

  // Quien no ha entrado ve qué falta, pero no puede subir nada
  await page.goto(`${path}/m/1`);
  const section = page.locator(".game-replays");
  await expect(section).toContainText("0 de 3 partidas");
  await expect(section.locator("form")).toHaveCount(0);

  await signIn(context, ana, baseURL!);
  await page.reload();
  const sent: number[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/tournaments/replays")) {
      sent.push(Number(request.headers()["content-length"] ?? 0));
    }
  });
  const won = replayFile("primera", ana.name, bea.name, 0);
  const lost = replayFile("segunda", bea.name, ana.name, 8);
  const strange = replayFile("otra-partida", "zzzz", "qqqq", 30);
  const broken = { ...won, name: "rota.replay", buffer: Buffer.from("esto no es una repetición") };
  const picker = section.locator("input[type=file]");
  await picker.setInputFiles([won, strange]);
  await picker.setInputFiles([lost, won, broken]);
  // Se ve qué hay en cada una antes de mandar nada, y se puede quitar la que no es
  const cards = section.locator(".replay-card");
  await expect(cards).toHaveCount(4);
  await expect(cards.first().locator("table").first()).toContainText(ana.name);
  await expect(cards.first().locator(".replay-card__score")).toHaveText(/Azul\s*3\s*Naranja\s*1/);
  await expect(cards.first().getByText("No reconocemos a nadie")).toBeHidden();
  await expect(cards.filter({ hasText: "rota.replay" })).toContainText("No se puede leer");
  const other = cards.filter({ hasText: "otra-partida.replay" });
  await expect(other.getByText("No reconocemos a nadie de esta serie")).toBeVisible();
  await other.getByRole("button", { name: "Quitar" }).click();
  await expect(cards).toHaveCount(3);
  expect(sent).toHaveLength(0);
  await section.getByRole("button", { name: "Confirmar y enviar 2 repeticiones" }).click();
  await expect(page.locator(".toast")).toContainText("ya cuentan en las estadísticas");
  await expect(section).toContainText("2 de 3 partidas");
  // Solo viaja la cabecera, no los megas de cada fichero
  expect(sent).toHaveLength(1);
  expect(sent[0]).toBeLessThan(64 * 1024);

  await upload(page, [won]);
  await expect(page.locator(".toast")).toContainText("ya estaban en la web");
  await picker.setInputFiles(broken);
  await expect(cards).toContainText("No se puede leer");
  await expect(section.getByRole("button", { name: /Confirmar/ })).toBeHidden();
  await cards.getByRole("button", { name: "Quitar" }).click();

  // Con otros nombres en el juego, la mira el staff
  await upload(page, [replayFile("tercera", "zzzz", "qqqq", 16)]);
  await expect(page.locator(".toast")).toContainText("El staff tiene que revisar");
  await expect(section).toContainText("1 repetición pendiente");

  await page.goto(`${path}?tab=stats`);
  const stats = page.locator(".tournament-stats");
  await expect(stats).toContainText("Con los datos de 2 de las 3 partidas jugadas");
  await expect(stats.locator("[data-stat='goals']")).toContainText(ana.name);

  await page.goto(`${path}/casters`);
  await expect(page.locator(".caster-leaders")).toContainText("Máximo goleador");
  await expect(page.locator(".caster-players")).toHaveText([/Goles: 4 ·/, /Goles: 4 ·/]);

  const admin = await browser.newPage({ baseURL });
  await signInStaff(admin, await createTournamentStaff());
  await admin.goto("/admin/alerts");
  const alert = admin
    .locator(".staff-alerts__tournament", { has: admin.locator(`a[href$="${tournament.slug}"]`) })
    .locator(".alert-card");
  await expect(alert).toContainText("1 repetición por revisar.");
  await expect(admin.locator("[data-alerts-count]")).toBeVisible();
  await alert.getByRole("link", { name: "Revisar" }).click();
  await expect(admin).toHaveURL(new RegExp(`/${tournament.slug}/replays\\?game=`));
  const inbox = admin.locator("[data-desk-region='inbox']");
  await expect(inbox).toContainText("Subida por");
  await inbox.getByLabel("Quién es zzzz en la web").selectOption({ label: ana.name });
  await inbox.getByRole("button", { name: /datos/ }).click();
  await expect(admin.locator(".toast")).toContainText("Datos guardados.");
  const list = admin.locator("[data-desk-region='list']");
  await expect(list).toContainText("Cuentan 3 · Por revisar 0 · Descartadas 0");
  await expect(list.locator("tbody tr")).toHaveCount(3);
  await expect(list).toContainText(`${ana.name} contra ${bea.name}`);
  // La mesa de realización no las mezcla con las del directo
  await admin.goto(`/admin/tournaments/${tournament.slug}/live`);
  await expect(admin.locator("[data-desk-region='inbox']")).not.toContainText(ana.name);
  await admin.goto(`/admin/tournaments/${tournament.slug}`);
  await admin.getByRole("link", { name: "Repeticiones", exact: true }).click();
  await expect(list.locator("tbody tr")).toHaveCount(3);
  await page.goto(`${path}/m/1`);
  await expect(section).toContainText("3 de 3 partidas");
  await expect(section).toContainText("ya cuenta para el ranking");
  await expect(section.locator("form")).toHaveCount(0);
});

test("the same game from both teams counts once, even when they send it at the same time", async ({
  browser,
  baseURL,
}) => {
  const ana = await createPlayer(unique("Ana"));
  const bea = await createPlayer(unique("Bea"));
  const tournament = await createFinishedSoloTournament([ana, bea]);
  const requests = await Promise.all(
    [ana, bea].map(async (player) => {
      const context = await browser.newContext({ baseURL });
      await signIn(context, player, baseURL!);
      return context.request;
    }),
  );
  const start = Date.now();
  /** El archivo que guarda cada equipo: ni el identificador, ni el orden, ni el reloj coinciden. */
  const saved = (team: number, minutes: number, saves: number) => {
    const players = [
      { name: ana.name, team: 0, goals: 2, shots: 4, score: 400 },
      { name: bea.name, team: 1, goals: 1, saves, score: 300 + saves },
    ] as const;
    return Buffer.from(
      fakeReplay({
        guid: `${minutes}-${team}`,
        startedAt: new Date(start + minutes * MINUTE + team * 40_000),
        blue: 2,
        orange: 1,
        players: team === 0 ? players : players.toReversed(),
      }),
    );
  };
  const send = async (team: number, buffer: Buffer) => {
    const response = await requests[team]!.post("/api/tournaments/replays", {
      headers: { origin: baseURL! },
      multipart: {
        slug: tournament.slug,
        number: "1",
        replay: { name: "game.replay", mimeType: "application/octet-stream", buffer },
      },
    });
    expect(response.status()).toBe(200);
    return (await response.json()) as { saved: number; known: number };
  };

  const both = await Promise.all([send(0, saved(0, 0, 5)), send(1, saved(1, 0, 5))]);
  expect(both.map((counts) => counts.saved).toSorted()).toEqual([0, 1]);
  expect(both.map((counts) => counts.known).toSorted()).toEqual([0, 1]);

  // Otra partida con el mismo marcador es otra, aunque también la suban a la vez
  const next = await Promise.all([send(0, saved(0, 9, 6)), send(1, saved(1, 9, 6))]);
  expect(next.map((counts) => counts.saved).toSorted()).toEqual([0, 1]);
  const page = await browser.newPage({ baseURL });
  await page.goto(`/es/tournaments/${tournament.slug}/m/1`);
  await expect(page.locator(".game-replays")).toContainText("2 de 3 partidas");
});

test("the replays fill in the result and confirm it without waiting for the rival", async ({
  page,
  context,
  baseURL,
}) => {
  const ana = await createPlayer(unique("Ana"));
  const bea = await createPlayer(unique("Bea"));
  const { tournament } = await createLiveSoloTournament([ana, bea]);
  // Los dos entraron en la sala hace media hora
  const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE).toISOString();
  // Aparte: al cambiar la hora, la base de datos les pide otra vez el check-in
  for (const change of [{ starts_at: ago(30) }, { ready_a_at: ago(31), ready_b_at: ago(31) }]) {
    const { error } = await serviceClient()
      .from("tournament_matches")
      .update(change)
      .eq("tournament_id", tournament.id);
    expect(error).toBeNull();
  }
  await signIn(context, ana, baseURL!);
  await page.goto(`/es/tournaments/${tournament.slug}/m/1`);
  await page.getByRole("button", { name: "Poner resultado" }).click();
  const dialog = page.getByRole("dialog");
  const goals = (name: string, n: number) =>
    dialog.getByLabel(`Goles de ${name} en la partida ${n}`);
  // Un mejor de 3 empieza con dos partidas; la tercera sale solo si hace falta
  await expect(goals(ana.name, 3)).toBeHidden();
  await dialog
    .locator("input[name='replay']")
    .setInputFiles([
      replayFile("segunda", ana.name, bea.name, -16),
      replayFile("primera", bea.name, ana.name, -25),
    ]);
  await expect(dialog.getByText("2 repeticiones listas")).toBeVisible();
  await expect(goals(ana.name, 1)).toHaveValue("1");
  await expect(goals(ana.name, 2)).toHaveValue("3");
  // Con una para cada uno falta la que decide
  await expect(goals(ana.name, 3)).toBeVisible();
  await dialog
    .locator("input[name='replay']")
    .setInputFiles(replayFile("tercera", ana.name, bea.name, -8));
  await expect(dialog.locator(".report-form__score")).toHaveText(/2\s*-\s*1|1\s*-\s*2/);
  await dialog.getByText("Ver jugadores").first().click();
  await expect(dialog.locator("[data-side='blue'] table").first()).toContainText(bea.name);
  await dialog.getByRole("button", { name: "Enviar resultado" }).click();

  await expect(page.locator(".toast")).toContainText("Resultado confirmado con las repeticiones");
  await expect(page.locator(".match-page__status")).toHaveText("Terminado");
  await expect(page.locator(".game-replays")).toContainText("3 de 3 partidas");
});
