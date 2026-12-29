import { expect, test, type Page } from "@playwright/test";
import { createSupabaseJoinRequestRepository } from "@/infrastructure/tryouts/join-request.supabase-repository";
import { signInStaff } from "./support/admin-login";
import { requireLocalSupabase } from "./support/db-test";
import { setRecruitmentPath } from "./support/recruitment";
import {
  E2E_JOIN_SUPERADMIN_EMAIL,
  createSuperadmin,
  serviceClient,
  unique,
} from "./support/supabase";

const LONG_ANSWER = "Llevo dos años organizando torneos de la comunidad.";

async function openForm(page: Page, path: string) {
  await page.goto(path);
  await page.locator("astro-island:not([ssr])").waitFor();
}

async function fillCommonFields(page: Page, discord: string) {
  await page.getByLabel(/Usuario de Discord/).fill(discord);
  await page.getByLabel("Día", { exact: true }).selectOption("15");
  await page.getByLabel("Mes", { exact: true }).selectOption("06");
  await page.getByLabel("Año", { exact: true }).selectOption("2000");
  await page.getByLabel("España", { exact: true }).check();
}

/** Pasa al paso siguiente; el formulario ignora un segundo toque seguido. */
async function advance(page: Page, button = "Siguiente") {
  await page.waitForTimeout(550);
  await page.getByRole("button", { name: button }).click();
}

test("lists the four ways in with their status", async ({ page }) => {
  await page.goto("/es/join");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const path of ["player", "staff", "creator", "game"]) {
    const card = page.locator(`[data-path="${path}"]`);
    await expect(card).toHaveAttribute("href", `/es/join/${path}`);
    await expect(card.locator("[data-path-status]")).toBeVisible();
  }
});

test("sends the old tryouts address to the player path", async ({ page }) => {
  await page.goto("/en/tryouts");
  await expect(page).toHaveURL(/\/en\/join\/player$/);
});

test("shows the not found page for an unknown path", async ({ page }) => {
  const response = await page.goto("/es/join/coach");
  expect(response?.status()).toBe(404);
});

test("only accepts POST at the join API", async ({ request }) => {
  const response = await request.get("/api/join");
  expect(response.status()).toBe(405);
});

// Abren y cierran vías en la base de datos compartida: uno detrás de otro
test.describe.serial("join paths with the database", () => {
  test.beforeEach(() => requireLocalSupabase());

  test("checks the staff form and sends only the staff fields", async ({ page }) => {
    await setRecruitmentPath("staff", { summary: { es: "Buscamos editor de vídeo", en: null } });
    let submitted: Record<string, unknown> | undefined;
    await page.route("**/api/join", async (route) => {
      submitted = route.request().postDataJSON();
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    await openForm(page, "/es/join/staff");
    await expect(page.getByText("Buscamos editor de vídeo").first()).toBeVisible();
    await advance(page);
    // Por rol: la barra de desarrollo de Astro repite los textos de la isla en sus props
    await expect(page.getByRole("alert").filter({ hasText: "Elige un rol" })).toBeVisible();

    await page.getByLabel("Casters y directos").check();
    await advance(page);
    await page.getByLabel("3 a 5", { exact: true }).check();
    await page.getByLabel(/Qué experiencia tienes/).fill(LONG_ANSWER);
    await page.getByLabel(/Qué te gustaría aportar/).fill(LONG_ANSWER);
    await advance(page);
    await fillCommonFields(page, "staff_one");
    await advance(page);
    await advance(page, "Enviar solicitud");

    await expect(page.getByRole("heading", { name: "Solicitud enviada" })).toBeFocused();
    expect(submitted).toMatchObject({
      path: "staff",
      staffRole: "caster",
      availability: "3-5 h/semana",
      discord: "staff_one",
      birthDate: "2000-06-15",
      locale: "es",
    });
    expect(submitted).not.toHaveProperty("platforms");
  });

  test("stores a creator application", async ({ page }) => {
    await setRecruitmentPath("creator");
    const discord = unique("creator").replace(/\W/g, "_").toLowerCase();

    await openForm(page, "/es/join/creator");
    await page.getByRole("checkbox", { name: "Twitch" }).check();
    await page.getByLabel(/Enlaces a tus canales/).fill("https://twitch.tv/crow6");
    await advance(page);
    await page.getByLabel(/Cuéntanos sobre tu contenido/).fill(LONG_ANSWER);
    await page.getByLabel(/Qué te gustaría aportar/).fill(LONG_ANSWER);
    await advance(page);
    await fillCommonFields(page, discord);
    await advance(page);
    await advance(page, "Enviar solicitud");
    await expect(page.getByRole("heading", { name: "Solicitud enviada" })).toBeVisible();

    const { data } = await serviceClient()
      .from("join_requests")
      .select("path, platforms, links, status")
      .eq("discord", discord)
      .single();
    expect(data).toEqual({
      path: "creator",
      platforms: ["twitch"],
      links: "https://twitch.tv/crow6",
      status: "new",
    });
  });

  test("closes a path on the site and at the API", async ({ page }) => {
    await setRecruitmentPath("game", { isOpen: false });

    await page.goto("/es/join/game");
    await expect(
      page.getByRole("heading", { name: "Esta vía está cerrada ahora mismo" }),
    ).toBeVisible();
    await expect(page.locator(".application")).toHaveCount(0);

    const status = await page.evaluate(async () => {
      const response = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: "game",
          game: "Valorant",
          gameRoster: "team",
          discord: "game_one",
          birthDate: "2000-06-15",
          country: "España",
          experience: "Jugamos ligas desde hace dos años.",
          motivation: "Queremos abrir sección de Valorant.",
          locale: "es",
        }),
      });
      return response.status;
    });
    expect(status).toBe(409);

    await setRecruitmentPath("game");
  });

  test("lets the staff open, date and review from the panel", async ({ page }) => {
    await setRecruitmentPath("creator", { isOpen: false });
    const discord = unique("panel").replace(/\W/g, "_").toLowerCase();
    await createSupabaseJoinRequestRepository(serviceClient()).save(
      {
        path: "game",
        game: "Rainbow Six",
        gameRoster: "solo",
        discord,
        birthDate: "1999-01-20",
        country: "Chile",
        experience: LONG_ANSWER,
        motivation: LONG_ANSWER,
      },
      "en",
      {},
    );

    await signInStaff(page, await createSuperadmin(E2E_JOIN_SUPERADMIN_EMAIL));
    await page.goto("/admin/join");

    const creator = page.locator('[data-recruitment-path="creator"]');
    await creator.getByRole("heading", { name: "Creador de contenido" }).click();
    await creator.getByLabel("Abierta").check();
    await creator.getByLabel("Último día abierto").fill("2099-12-31");
    await creator.getByLabel("Qué buscamos ahora (español)").fill("Streamers de Rocket League");
    await creator.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByRole("status")).toHaveText("Vía guardada.");

    await page.goto("/es/join");
    const card = page.locator('[data-path="creator"]');
    await expect(card.locator("[data-path-status]")).toHaveText("Abierto hasta el 31 de diciembre");
    await expect(card).toContainText("Streamers de Rocket League");

    await page.goto("/admin/join?path=game");
    await page.getByRole("link", { name: new RegExp(discord) }).click();
    await expect(page.getByText("Rainbow Six", { exact: true })).toBeVisible();
    await page.getByLabel("Notas internas").fill("Hablado por Discord");
    await page.getByRole("button", { name: "Contactada" }).click();
    await expect(page.getByRole("status")).toHaveText("Cambios guardados.");
    await expect(page.getByRole("button", { name: "Contactada" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByLabel("Notas internas")).toHaveValue("Hablado por Discord");

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Borrar solicitud" }).click();
    await expect(page.getByRole("status")).toHaveText("Solicitud borrada.");
    await expect(page.getByRole("link", { name: discord })).toHaveCount(0);

    await setRecruitmentPath("creator");
  });
});
