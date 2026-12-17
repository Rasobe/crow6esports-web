import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { signInStaff } from "./support/admin-login";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, createTournamentStaff, unique } from "./support/supabase";
import { createFinishedSoloTournament } from "./support/tournaments";

requireLocalSupabase();

test.describe("results article", () => {
  test("a finished tournament comes with its news article ready", async ({ browser, baseURL }) => {
    const [ana, bea] = await Promise.all([
      createPlayer(unique("Ana")),
      createPlayer(unique("Bea")),
    ]);
    const tournament = await createFinishedSoloTournament([ana, bea]);
    const staff = await createTournamentStaff();
    const page = await browser.newPage({ baseURL });
    await signInStaff(page, staff);

    await page.goto(`/admin/tournaments/${tournament.slug}`);
    const section = page.getByRole("region", { name: "Noticia de resultados" });
    await expect(section).toBeVisible();

    await expect(section.getByLabel("Título").first()).toHaveValue(
      `${ana.name} gana el torneo ${tournament.name}`,
    );
    await expect(section.getByLabel("Slug").first()).toHaveValue(`resultados-${tournament.slug}`);
    await expect(section.getByLabel("Traducción").first()).toHaveValue(
      `${tournament.slug}-results`,
    );
    const body = section.getByLabel("Cuerpo (MDX)").first();
    await expect(body).toHaveValue(new RegExp(`${ana.name}.*2-1`, "s"));
    await expect(body).toHaveValue(new RegExp(`/es/tournaments/${tournament.slug}`));

    // El .mdx descargado trae el frontmatter que pide la colección de noticias
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      section.getByRole("button", { name: "Descargar .mdx" }).first().click(),
    ]);
    expect(download.suggestedFilename()).toBe(`resultados-${tournament.slug}.mdx`);
    const file = await readFile(await download.path(), "utf8");
    expect(file).toMatch(/^---\r?\ntitle: ".+"\r?\nlocale: es\r?\n/);
    expect(file).toContain(`translationSlug: ${tournament.slug}-results`);

    // La versión en inglés está plegada al principio
    await section.getByText("English").click();
    await expect(section.getByLabel("Título").nth(1)).toHaveValue(
      `${ana.name}, champion of the ${tournament.name}`,
    );
  });
});
