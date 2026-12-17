import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { signInStaff, totp } from "./support/admin-login";
import { createSuperadmin, createTournamentStaff } from "./support/supabase";

const REQUEST_ID = "0b6d5f0e-8f3b-4c43-9a55-6f2a3d8d5c11";

test.describe("admin panel without a session", () => {
  for (const path of [
    "/admin",
    "/admin/tryouts",
    `/admin/tryouts/${REQUEST_ID}`,
    "/admin/coaching",
  ]) {
    test(`redirects ${path} to the login`, async ({ page }) => {
      await page.goto(path);

      await expect(page).toHaveURL(/\/admin\/login$/);
      await expect(page.getByRole("heading", { name: "Acceso al panel" })).toBeVisible();
    });
  }

  test("keeps the login out of search engines", async ({ page }) => {
    const response = await page.goto("/admin/login");

    expect(response?.headers()["x-robots-tag"]).toContain("noindex");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    expect(response?.headers()["cache-control"]).toContain("no-store");
  });

  test("answers 401 to API calls and never touches the data", async ({ request }) => {
    const review = await request.post(`/api/admin/tryouts/${REQUEST_ID}`, {
      form: { status: "accepted", notes: "x" },
    });
    const logout = await request.post("/api/admin/logout");

    expect(review.status()).toBe(401);
    await expect(review.json()).resolves.toEqual({ error: "unauthorized" });
    expect(logout.status()).toBe(401);
  });

  test("shows a generic error for wrong credentials and stays on the login", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Correo").fill("nobody@example.com");
    await page.getByLabel("Contraseña").fill("not-the-password");
    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page).toHaveURL(/\/admin\/login\?error=1$/);
    await expect(page.getByRole("alert")).toHaveText(/No se pudo iniciar sesión/);
  });
});

test.describe("admin stays out of the public site", () => {
  test("is disallowed in robots.txt and absent from the sitemap", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    const sitemap = await (await request.get("/sitemap.xml")).text();

    expect(robots).toContain("Disallow: /admin");
    expect(robots).toContain("Disallow: /api/admin");
    expect(sitemap).not.toContain("/admin");
  });

  test("is not linked from the public pages", async ({ page }) => {
    for (const path of ["/es", "/es/tryouts", "/es/coaching"]) {
      await page.goto(path);
      await expect(page.locator('a[href^="/admin"]')).toHaveCount(0);
    }
  });
});

// Los dos usan al mismo superadmin, y cada uno le cambia la contraseña y le borra el 2FA: en serie
test.describe.serial("staff sign in", () => {
  test("signs in with real credentials and the authenticator app (2FA)", async ({ page }) => {
    requireLocalSupabase();
    const admin = await createSuperadmin();

    await page.goto("/admin/tryouts");
    await expect(page).toHaveURL(/\/admin\/login$/);

    await page.getByLabel("Correo").fill(admin.email);
    await page.getByLabel("Contraseña").fill(admin.password);
    await page.getByRole("button", { name: "Entrar" }).click();

    // Con la contraseña sola no se ve nada del panel: primero, configurar la app
    await expect(page).toHaveURL(/\/admin\/2fa$/);
    await expect(page.getByRole("heading", { name: "Protege tu cuenta" })).toBeVisible();
    await expect(page.getByRole("img", { name: /Código QR/ })).toBeVisible();
    await page.goto("/admin/tryouts");
    await expect(page).toHaveURL(/\/admin\/2fa$/);
    const secret = (await page.getByTestId("totp-secret").textContent())!.trim();

    // Un código mal puesto no recarga la página: el QR que ya está en el móvil sigue valiendo
    await page.getByLabel("Código de 6 cifras").fill("000000");
    await page.getByRole("button", { name: "Activar y entrar" }).click();
    await expect(page.getByRole("alert")).toContainText("El código no es correcto");
    await expect(page.getByTestId("totp-secret")).toHaveText(secret);

    await page.getByLabel("Código de 6 cifras").fill(totp(secret));
    await page.getByRole("button", { name: "Activar y entrar" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Resumen" })).toBeVisible();

    await page.getByRole("button", { name: "Salir" }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);

    // La segunda vez ya solo pide el código (el de la ventana siguiente: el anterior ya se usó)
    await page.getByLabel("Correo").fill(admin.email);
    await page.getByLabel("Contraseña").fill(admin.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("heading", { name: "Código de tu app" })).toBeVisible();
    await expect(page.getByTestId("totp-secret")).toHaveCount(0);
    await page.getByLabel("Código de 6 cifras").fill(totp(secret, Date.now() + 30_000));
    await page.getByRole("button", { name: "Verificar" }).click();
    await expect(page).toHaveURL(/\/admin$/);
  });

  test("a superadmin resets the 2FA of a staff member who lost their phone", async ({
    browser,
    baseURL,
  }) => {
    requireLocalSupabase();
    const staff = await createTournamentStaff();
    const staffPage = await browser.newPage({ baseURL });
    await signInStaff(staffPage, staff);
    await staffPage.getByRole("button", { name: "Salir" }).click();

    const boss = await browser.newPage({ baseURL });
    await signInStaff(boss, await createSuperadmin());
    await boss.goto("/admin/staff");
    boss.once("dialog", (dialog) => dialog.accept());
    await boss
      .getByRole("row", { name: new RegExp(staff.email) })
      .getByRole("button", { name: "Restablecer 2FA" })
      .click();
    await expect(boss.getByRole("status")).toContainText("Doble factor restablecido");

    // Vuelve a entrar y configura la app otra vez
    await signInStaff(staffPage, staff);
    await expect(staffPage).toHaveURL(/\/admin\/alerts$/);
  });
});
