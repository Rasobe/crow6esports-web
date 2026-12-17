import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, signIn, unique } from "./support/supabase";

requireLocalSupabase();

test("a team logo is uploaded with a small copy for lists", async ({ browser, baseURL }) => {
  const captain = await createPlayer(unique("Capi"));
  const context = await browser.newContext({ baseURL });
  await signIn(context, captain, baseURL!);
  const page = await context.newPage();

  await page.goto("/es/account/teams");
  await page.getByLabel("Nombre del equipo").fill(unique("Cuervos"));
  await page.getByRole("textbox", { name: "Tag", exact: true }).fill("CRW");
  await page.getByRole("button", { name: "Crear equipo" }).click();
  await expect(page).toHaveURL(/\/es\/community\/teams\/[0-9a-f-]{36}/);
  await page.waitForLoadState("networkidle");

  // El navegador ajusta la imagen (512 px) a 256 y a la copia de 96 antes de enviarla
  const uploaded = page.waitForResponse(
    (response) => response.url().endsWith("/api/teams/logo") && response.status() === 303,
  );
  await page.locator('input[type="file"][name="logo"]').setInputFiles("public/icon-512.png");
  await uploaded;

  const logo = page.locator(".team-logo-form .team-mark__image");
  await expect(logo).toHaveAttribute("srcset", /-96\.webp 96w, .+\.png 256w$/);
  const [small, whole] = (await logo.getAttribute("srcset"))!
    .split(", ")
    .map((candidate) => candidate.split(" ")[0]!);

  const smallResponse = await page.request.get(small!);
  expect(smallResponse.headers()["content-type"]).toBe("image/webp");
  expect(smallResponse.headers()["cache-control"]).toContain("immutable");
  const wholeResponse = await page.request.get(whole!);
  expect(wholeResponse.headers()["content-type"]).toBe("image/png");
  expect((await smallResponse.body()).length).toBeLessThan((await wholeResponse.body()).length / 3);
  await context.close();
});
