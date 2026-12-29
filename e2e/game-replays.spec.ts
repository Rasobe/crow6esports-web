import { expect, test, type Page } from "@playwright/test";
import { fakeReplay } from "../src/domain/tournaments/replay-header.fixtures";
import { requireLocalSupabase } from "./support/db-test";
import { signInStaff } from "./support/admin-login";
import { createPlayer, createTournamentStaff, signIn, unique } from "./support/supabase";
import { createFinishedSoloTournament } from "./support/tournaments";

requireLocalSupabase();

const MINUTE = 60_000;

/** Una partida que gana el azul 3-1, con todo lo que pesa una repetición de verdad detrás. */
function replayFile(name: string, blue: string, orange: string, minutes: number) {
  const header = fakeReplay({
    guid: `${name}-${blue}`,
    startedAt: new Date(Date.now() + minutes * MINUTE),
    blue: 3,
    orange: 1,
    players: [
      { name: blue, team: 0, goals: 3, shots: 5, score: 620 },
      { name: orange, team: 1, goals: 1, saves: 6, score: 480 },
    ],
  });
  const buffer = Buffer.concat([header, Buffer.alloc(2 * 1024 * 1024)]);
  return { name: `${name}.replay`, mimeType: "application/octet-stream", buffer };
}

async function upload(page: Page, files: ReturnType<typeof replayFile>[]) {
  await page.getByLabel("Repeticiones (.replay), varias a la vez").setInputFiles(files);
  await page.getByRole("button", { name: "Subir repeticiones" }).click();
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
  await expect(section).toContainText("0 de 3 partidas con datos");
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
  await upload(page, [won, lost]);
  await expect(page.locator(".toast")).toContainText("ya cuentan en las estadísticas");
  await expect(section).toContainText("2 de 3 partidas con datos");
  // Solo viaja la cabecera, no los megas de cada fichero
  expect(sent).toHaveLength(1);
  expect(sent[0]).toBeLessThan(64 * 1024);

  await upload(page, [won]);
  await expect(page.locator(".toast")).toContainText("ya estaban en la web");
  await upload(page, [{ ...won, buffer: Buffer.from("esto no es una repetición") }]);
  await expect(page.locator(".toast")).toContainText("No se puede leer ninguna");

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
  await admin.goto(`/admin/tournaments/${tournament.slug}/live`);
  const inbox = admin.locator("[data-desk-region='inbox']");
  await expect(inbox).toContainText("Repetición subida por");
  await inbox.getByLabel("Quién es zzzz en la web").selectOption({ label: ana.name });
  await inbox.getByRole("button", { name: /datos/ }).click();
  await expect(admin.locator(".toast")).toContainText("Datos guardados.");
  await page.goto(`${path}/m/1`);
  await expect(section).toContainText("3 de 3 partidas con datos");
  await expect(section.locator("form")).toHaveCount(0);
});
