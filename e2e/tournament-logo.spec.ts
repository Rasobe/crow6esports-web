import { expect, test, type Page } from "@playwright/test";
import { signInStaff } from "./support/admin-login";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, createTournamentStaff, unique } from "./support/supabase";
import { createFinishedSoloTournament } from "./support/tournaments";

requireLocalSupabase();

/** Un PNG transparente con un rectángulo de color, dibujado en el navegador. */
async function drawPng(page: Page, width: number, height: number, color: string) {
  const base64 = await page.evaluate(
    ([w, h, fill]) => {
      const canvas = document.createElement("canvas");
      canvas.width = w + 40;
      canvas.height = h + 40;
      const context = canvas.getContext("2d")!;
      context.fillStyle = fill;
      context.fillRect(20, 20, w, h);
      return canvas.toDataURL("image/png").split(",")[1]!;
    },
    [width, height, color] as const,
  );
  return { name: "logo.png", mimeType: "image/png", buffer: Buffer.from(base64, "base64") };
}

test("the sponsor goes inside the tournament logo everywhere, and one click removes it", async ({
  browser,
  baseURL,
}) => {
  const players = [await createPlayer(unique("Ana")), await createPlayer(unique("Bea"))] as const;
  const tournament = await createFinishedSoloTournament(players);
  const { slug, name } = tournament;
  const places = [
    `/es/tournaments/${slug}`,
    "/es/tournaments",
    `/es/tournaments/${slug}/m/1`,
    `/es/tournaments/${slug}/logo`,
    ...["starting", "brb", "next", "podium"].map((kind) => `/es/tournaments/${slug}/scene/${kind}`),
  ];
  const visitor = await browser.newPage({ baseURL });
  const logo = visitor.locator(`img.tournament-logo[alt^="${name}"]`);
  const expectAlt = async (alt: string | null) => {
    for (const path of places) {
      await visitor.goto(path);
      if (alt === null) {
        await expect(logo, path).toHaveCount(0);
        continue;
      }
      await expect(logo, path).toHaveAttribute("alt", alt);
      await expect
        .poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth), path)
        .toBeGreaterThan(0);
    }
  };
  await expectAlt(null);

  const admin = await browser.newPage({ baseURL });
  await signInStaff(admin, await createTournamentStaff());
  await admin.goto(`/admin/tournaments/${slug}`);
  const panel = admin.locator("#logo");
  await panel.getByText("Logo y patrocinador").click();
  await admin.waitForFunction(() => customElements.get("tournament-logo-form"));

  await panel
    .getByLabel(/^Logo del torneo/)
    .setInputFiles(await drawPng(admin, 600, 400, "#fbbc00"));
  await panel
    .getByLabel(/^Logo del patrocinador/)
    .setInputFiles(await drawPng(admin, 500, 80, "#1b2a6b"));
  // Se ve antes de guardar, con la marca ya dentro
  await expect(panel.locator("canvas")).toBeVisible();
  await panel.getByLabel("Nombre del patrocinador").fill("Marca E2E");
  await panel.getByRole("button", { name: "Guardar logo" }).click();
  await expect(admin.locator(".toast")).toContainText("Cambios guardados");
  await expectAlt(`${name} · Marca E2E`);

  // Cambiar solo el nombre vuelve a componer con lo guardado
  await panel.getByLabel("Nombre del patrocinador").fill("Marca nueva");
  await panel.getByRole("button", { name: "Guardar logo" }).click();
  await expect(panel.getByRole("img")).toHaveAttribute("alt", `${name} · Marca nueva`);

  await panel.getByRole("button", { name: "Quitar patrocinador" }).click();
  await expect(panel.getByRole("img")).toHaveAttribute("alt", name);
  await expectAlt(name);

  await panel.getByRole("button", { name: "Quitar todo" }).click();
  await expect(panel.getByRole("img")).toHaveCount(0);
  await expectAlt(null);
});
