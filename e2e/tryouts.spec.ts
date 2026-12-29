import { expect, test, type Page } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { setRecruitmentPath } from "./support/recruitment";

// El formulario solo sale con la vía de jugador abierta, y su estado vive en la base de datos.
// Ningún otro spec la cierra, así que los tests en paralelo la ven siempre abierta.
test.beforeAll(async () => {
  if (process.env.E2E_SUPABASE_URL) await setRecruitmentPath("player");
});

test.beforeEach(() => requireLocalSupabase());

async function openTryouts(page: Page) {
  await page.goto("/es/join/player");
  await page.locator("astro-island:not([ssr])").waitFor();
}

const next = (page: Page) => page.getByRole("button", { name: "Siguiente" });

async function fillLevel(page: Page) {
  await page.getByLabel("Epic", { exact: true }).check();
  await page.getByLabel("Nick en el juego").fill("Cuervo 6");
  await page.getByLabel("MMR actual en 2v2").fill("1930");
  await page.getByLabel("Peak en 2v2").fill("2010");
}

async function submitStep(page: Page, title: string) {
  // El formulario ignora un segundo toque seguido al cambiar de paso
  await page.waitForTimeout(550);
  await next(page).click();
  await expect(page.getByRole("heading", { level: 2, name: title })).toBeFocused();
}

test("validates a step only when advancing and clears an error as it is fixed", async ({
  page,
}) => {
  await openTryouts(page);
  await expect(page.getByRole("heading", { name: "Cómo es el proceso" })).toBeHidden();
  const nick = page.getByLabel("Nick en el juego");
  await nick.focus();
  await page.getByLabel("Peak en 2v2").focus();
  await expect(page.getByRole("alert")).toHaveCount(0);

  await next(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "Elige tu plataforma" })).toBeVisible();
  await expect(nick).toHaveAttribute("aria-invalid", "true");
  await nick.fill("Cuervo 6");
  await expect(nick).toHaveAttribute("aria-invalid", "false");
});

test("completes the steps, reviews the answers and shows the success state", async ({ page }) => {
  let submitted: Record<string, unknown> | undefined;
  let attempts = 0;
  await page.route("**/api/contact", async (route) => {
    submitted = route.request().postDataJSON();
    attempts += 1;
    // El primer envío falla: las respuestas se conservan y se puede repetir
    return route.fulfill({ status: attempts === 1 ? 500 : 200, body: "{}" });
  });
  // Primera página de la sesión, con utm: la atribución debe sobrevivir a la navegación
  await page.goto("/es?utm_source=Instagram&utm_medium=social&utm_campaign=lanzamiento");
  await page.waitForFunction(() => sessionStorage.getItem("crow6.attribution"));
  await openTryouts(page);

  await fillLevel(page);
  await submitStep(page, "¿Cuándo puedes jugar?");
  await page.getByLabel("Viernes").check();
  await page.getByLabel("Sábado").check();
  await page.getByLabel("19:00 a 22:00").check();
  await submitStep(page, "¿Has jugado en algún equipo?");
  await page.getByLabel("No, todavía no").check();
  await expect(page.getByLabel("¿En cuáles?")).toHaveCount(0);

  // Al recargar sigue donde estaba
  await page.reload();
  await expect(page.getByLabel("No, todavía no")).toBeChecked();
  await submitStep(page, "¿Cómo juegas en equipo?");
  await page.getByLabel("Mecánicas").check();
  await page.getByLabel(/falla la misma jugada/).fill("Hablo con calma y buscamos una solución");
  await page.getByLabel(/Por qué quieres jugar/).fill("Un entorno competitivo serio");
  await submitStep(page, "¿Dónde te escribimos?");
  await page.getByLabel("Usuario de Discord").fill("player_one");
  await page.getByLabel("Día", { exact: true }).selectOption("15");
  await page.getByLabel("Mes", { exact: true }).selectOption("06");
  await page.getByLabel("Año", { exact: true }).selectOption("2005");
  await page.getByLabel("Otro país").check();
  await page.getByLabel("¿En qué país?").fill("Chile");
  await submitStep(page, "Repasa y envía");

  // Corregir un paso devuelve al resumen
  await page.getByRole("button", { name: "Cambiar: Nivel" }).click();
  await page.getByLabel("Peak en 2v2").fill("2020");
  await page.waitForTimeout(550);
  await page.getByRole("button", { name: "Volver al resumen" }).click();
  await expect(page.getByText("2020", { exact: true })).toBeVisible();

  await page.waitForTimeout(550);
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(page.locator(".toast")).toContainText("No se pudo enviar la solicitud");
  await page.getByRole("button", { name: "Enviar solicitud" }).click();

  await expect(page.getByRole("heading", { name: "Solicitud enviada" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Cómo es el proceso" })).toBeVisible();
  await expect(page.getByText("te escribimos por Discord a player_one")).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("crow6.application.player"))).toBeNull();
  expect(submitted).toMatchObject({
    sourcePage: "/es",
    utmSource: "instagram",
    utmMedium: "social",
    utmCampaign: "lanzamiento",
    locale: "es",
    birthDate: "2005-06-15",
    country: "Chile",
    availableDays: ["fri", "sat"],
    scheduleType: "fixed",
    scheduleFrom: "19:00",
    scheduleTo: "22:00",
    teamStatus: "never",
    peak: "2020",
    rltracker: "https://rocketleague.tracker.network/rocket-league/profile/epic/Cuervo%206",
  });
});

test("does not skip a step with a double tap", async ({ page }) => {
  await openTryouts(page);
  await fillLevel(page);
  await next(page).dblclick();
  await expect(
    page.getByRole("heading", { level: 2, name: "¿Cuándo puedes jugar?" }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("asks for the hours only with another schedule", async ({ page }) => {
  await openTryouts(page);
  await fillLevel(page);
  await submitStep(page, "¿Cuándo puedes jugar?");
  await page.getByLabel("Domingo").check();
  await page.getByLabel("Otro horario").check();
  await page.waitForTimeout(550);
  await next(page).click();
  await expect(
    page.locator(".select-field__error", { hasText: "Elige la hora de inicio" }),
  ).toBeVisible();
});

test("rejects malformed submissions at the API", async ({ request }) => {
  const response = await request.post("/api/contact", { data: { discord: "only-this" } });
  expect(response.status()).toBe(400);
});

test("only accepts POST at the contact API", async ({ request }) => {
  const response = await request.get("/api/contact");
  expect(response.status()).toBe(405);
  expect(response.headers()["allow"]).toBe("POST");
});

test("validates each step of the form in English", async ({ page }) => {
  await page.goto("/en/join/player");
  await page.locator("astro-island:not([ssr])").waitFor();

  await page.getByRole("button", { name: "Next" }).click();
  await expect(
    page.locator(".text-field__error", { hasText: "Type your in-game name" }),
  ).toBeVisible();
});
