import { expect, test, type Page } from "@playwright/test";

const MESSAGE = "Queremos sortear un mando con vuestra comunidad.";

async function openForm(page: Page) {
  await page.goto("/es/collaborate");
  await page.locator("astro-island:not([ssr])").first().waitFor();
}

async function fillForm(page: Page) {
  await page.getByLabel("Tu nombre").fill("Ana");
  await page.getByLabel("Correo", { exact: false }).first().fill("ana@example.com");
  await page.getByLabel(/Qué tienes en mente/).fill(MESSAGE);
}

test("checks the proposal and sends it with the chosen kind", async ({ page }) => {
  let submitted: Record<string, unknown> | undefined;
  await page.route("**/api/collaborate", async (route) => {
    submitted = route.request().postDataJSON();
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await openForm(page);

  await page.getByRole("button", { name: "Enviar propuesta" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Escribe un correo válido" }),
  ).toBeVisible();
  expect(submitted).toBeUndefined();

  await page.getByRole("radio", { name: /Creador/ }).check();
  await page.getByLabel(/^Canal/).fill("CuervoTV");
  await fillForm(page);
  await page.getByRole("button", { name: "Enviar propuesta" }).click();

  await expect(page.getByRole("heading", { name: "Propuesta enviada" })).toBeFocused();
  expect(submitted).toMatchObject({
    kind: "creator",
    organization: "CuervoTV",
    contactName: "Ana",
    email: "ana@example.com",
    message: MESSAGE,
  });
});

test("keeps what was written when it could not be sent", async ({ page }) => {
  await page.route("**/api/collaborate", (route) => route.fulfill({ status: 502, body: "{}" }));
  await openForm(page);
  await page.getByLabel(/^Marca\s*\*/).fill("Mandos Pérez");
  await fillForm(page);
  await page.getByRole("button", { name: "Enviar propuesta" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "No se ha podido enviar" })).toBeVisible();
  await expect(page.getByLabel(/Qué tienes en mente/)).toHaveValue(MESSAGE);
});

test("shows the ideas of the chosen kind on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openForm(page);
  const ideas = page.locator(".collaborate-form__ideas");
  await expect(ideas).toContainText("Tu logo en nuestros directos");
  await page.getByRole("radio", { name: "Creador" }).check();
  await expect(ideas).toContainText("Directos juntos");
  await expect(ideas).not.toContainText("Tu logo");
});

test("is linked from the footer and from about us", async ({ page }) => {
  await page.goto("/es/about-us");
  await expect(
    page.getByRole("contentinfo").getByRole("link", { name: "Colabora" }),
  ).toHaveAttribute("href", "/es/collaborate");
  await expect(page.locator('main a[href="/es/collaborate"]')).toBeVisible();
});

test("only accepts POST at the collaborate API", async ({ request }) => {
  expect((await request.get("/api/collaborate")).status()).toBe(405);
});
