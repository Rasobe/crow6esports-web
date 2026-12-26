import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { CROW_CUP } from "@config/crow-cup";
import type { TournamentStatus } from "@/domain/tournaments/tournament";
import { requireLocalSupabase } from "./support/db-test";
import { serviceClient } from "./support/supabase";

requireLocalSupabase();
// Todos comparten el único torneo con ese slug
test.describe.configure({ mode: "serial" });

const PATH = `/es${CROW_CUP.route}`;
const IMAGE = "/api/tournaments/crow-cup-image?l=es";
const HOUR = 60 * 60 * 1000;

async function removeCup() {
  const { error } = await serviceClient().from("tournaments").delete().eq("slug", CROW_CUP.slug);
  if (error) throw new Error(`tournaments: ${error.message}`);
}

async function putCup(status: TournamentStatus) {
  await removeCup();
  const startsAt = Date.now() + 30 * 24 * HOUR;
  const { error } = await serviceClient()
    .from("tournaments")
    .insert({
      slug: CROW_CUP.slug,
      name: "Crow Cup",
      mode: "3v3",
      format: "double_elim",
      capacity: 16,
      is_private: false,
      status,
      starts_at: new Date(startsAt).toISOString(),
      registration_closes_at: new Date(startsAt - 48 * HOUR).toISOString(),
      best_of_upper: 5,
      best_of_lower: 5,
      best_of_final: 7,
      grand_final_reset: false,
    });
  if (error) throw new Error(`tournaments: ${error.message}`);
}

test.afterAll(removeCup);

for (const [name, prepare] of [
  ["does not exist", removeCup],
  ["is a draft", () => putCup("draft")],
] as const) {
  test(`nothing shows the cup while its tournament ${name}`, async ({ request }) => {
    await prepare();
    expect((await request.get(PATH)).status()).toBe(404);
    expect((await request.get(IMAGE)).status()).toBe(404);
    for (const path of ["/sitemap.xml", "/llms.txt"]) {
      expect(await (await request.get(path)).text(), path).not.toContain(CROW_CUP.route);
    }
    const list = await (await request.get("/es/tournaments")).text();
    expect(list).not.toContain(`href="${PATH}"`);
    expect(await (await request.get("/es")).text()).not.toContain(`href="${PATH}"`);
  });
}

test("opening registration publishes the page, its image and its links", async ({
  page,
  request,
}) => {
  await putCup("registration");
  const image = await request.get(IMAGE);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toBe("image/png");
  expect(await (await request.get("/sitemap.xml")).text()).toContain(
    `<loc>https://crow6esports.com${PATH}</loc>`,
  );

  await page.goto("/es");
  await expect(page.getByRole("link", { name: "Apúntate a la Crow Cup" })).toHaveAttribute(
    "href",
    PATH,
  );

  await page.goto("/es/tournaments");
  await page.locator(".crow-cup-banner").click();
  await expect(page).toHaveURL(new RegExp(`${PATH}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Torneo de Rocket League");
  await expect(page.getByText("PSYONIX LLC")).toBeVisible();
  await page.getByRole("link", { name: "Inscribe a tu equipo" }).first().click();
  await expect(page).toHaveURL(/\/es\/tournaments\/crow-cup$/);
});

test("has no accessibility violations", async ({ page }) => {
  await putCup("registration");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PATH);
  await page.waitForLoadState("networkidle");
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("astro-dev-toolbar")
    .analyze();
  expect(violations.map(({ id, nodes }) => `${id} (${nodes.length})`)).toEqual([]);
});

test("stops inviting to register once the tournament is on", async ({ page }) => {
  await putCup("live");
  await page.goto(PATH);
  await expect(page.getByRole("link", { name: "Ver en directo" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Inscribe a tu equipo" })).toHaveCount(0);
});

test("the cup carries its sponsor inside the logo", async ({ page, request }) => {
  await putCup("registration");
  const client = serviceClient();
  const file = `${randomUUID()}-${Date.now()}.png`;
  const { error: uploadError } = await client.storage
    .from("tournament-logos")
    .upload(file, readFileSync("public/images/crow-cup/logo.png"), { contentType: "image/png" });
  expect(uploadError).toBeNull();
  const { error } = await client
    .from("tournaments")
    .update({
      logo_file: file,
      sponsor_name: "Marca E2E",
      sponsor_logo_file: file,
      sponsored_logo_file: file,
    })
    .eq("slug", CROW_CUP.slug);
  expect(error).toBeNull();

  const logo = page.getByRole("img", { name: "Crow Cup · Marca E2E" });
  await page.goto(PATH);
  await expect(logo).toHaveAttribute("src", `/api/tournaments/logos/${file}`);
  await page.goto("/es/tournaments");
  await expect(logo.first()).toHaveAttribute("src", `/api/tournaments/logos/${file}`);
  expect((await request.get(IMAGE)).status()).toBe(200);
});
