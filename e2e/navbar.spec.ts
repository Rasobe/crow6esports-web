import { expect, test, type Page } from "@playwright/test";

test.describe("mobile menu", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("keeps the header above the backdrop while the menu is open", async ({ page }) => {
    await page.goto("/es/team", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Abrir menú" }).click();

    // `trial` comprueba que nada tapa el elemento: antes la capa difuminada cubría la cabecera
    await page.locator(".navbar__brand").click({ trial: true });
    await page.getByRole("button", { name: "Cerrar menú" }).click({ trial: true });
    const menu = page.getByRole("navigation", { name: "Menú de navegación" });
    await expect(menu.getByRole("link", { name: "Plantilla" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("closes the menu and lets the page scroll again after choosing a link", async ({ page }) => {
    await page.goto("/es", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Abrir menú" }).click();
    await page
      .getByRole("navigation", { name: "Menú de navegación" })
      .getByRole("link", { name: "Coaching" })
      .click();

    await expect(page).toHaveURL(/\/es\/coaching$/);
    await expect(page.getByRole("button", { name: "Abrir menú" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
  });
});

const mockSession = (page: Page, session: object) =>
  page.route("**/api/players/session", (route) => route.fulfill({ json: session }));

test.describe("account on mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("signs in from the user icon in the header, like on desktop", async ({ page }) => {
    await mockSession(page, { signedIn: false });
    await page.goto("/es/team", { waitUntil: "networkidle" });

    await page.getByRole("button", { name: "Tu cuenta" }).click();
    await expect(
      page.locator(".account-menu__panel").getByRole("link", { name: "Iniciar sesión" }),
    ).toBeVisible();
  });

  test("keeps join and the language at the foot of the menu", async ({ page }) => {
    await mockSession(page, { signedIn: false });
    await page.goto("/es/team", { waitUntil: "networkidle" });

    await page.getByRole("button", { name: "Abrir menú" }).click();
    const menu = page.getByRole("navigation", { name: "Menú de navegación" });
    await expect(menu.getByRole("link", { name: "Únete al equipo" })).toBeVisible();
    await expect(menu.locator(".locale-switcher a")).toHaveCount(2);
    await expect(menu.getByRole("link", { name: "Iniciar sesión" })).toHaveCount(0);
  });
});

test("opens sign-in and the language from the user icon on desktop", async ({ page }) => {
  await mockSession(page, { signedIn: false });
  await page.goto("/es/team", { waitUntil: "networkidle" });

  await page.getByRole("button", { name: "Tu cuenta" }).click();
  const panel = page.locator(".account-menu__panel");
  await expect(panel.getByRole("link", { name: "Iniciar sesión" })).toBeVisible();
  await expect(panel.locator('.locale-switcher a[hreflang="en"]')).toHaveAttribute(
    "href",
    "/en/team",
  );
});

test.describe("account avatar", () => {
  const avatarUrl = "https://cdn.discordapp.com/avatars/1/a_0f1e2d3c.webp";
  const signedIn = {
    signedIn: true,
    displayName: "Rasobe",
    avatarUrl,
    publicId: null,
    pendingCheckIns: 0,
  };

  test("shows the Discord picture when the player has one", async ({ page }) => {
    await mockSession(page, signedIn);
    await page.route(avatarUrl, (route) =>
      route.fulfill({ path: "public/images/players/gato.webp" }),
    );
    await page.goto("/es/team", { waitUntil: "networkidle" });

    await expect(page.locator(".account-menu__avatar")).toBeVisible();
    await expect(page.locator(".account-menu__initial")).toBeHidden();
  });

  test("falls back to the initial when the picture does not load", async ({ page }) => {
    await mockSession(page, signedIn);
    await page.route(avatarUrl, (route) => route.fulfill({ status: 404 }));
    await page.goto("/es/team", { waitUntil: "networkidle" });

    await expect(page.locator(".account-menu__initial")).toHaveText("R");
    await expect(page.locator(".account-menu__avatar")).toBeHidden();
  });
});

test("marks the page as scrolled and shows the solid join button on desktop", async ({ page }) => {
  await page.goto("/es/team", { waitUntil: "networkidle" });

  await expect(page.locator(".navbar")).not.toHaveAttribute("data-scrolled", "");
  await expect(page.locator(".navbar__cta")).toHaveClass(/btn--primary/);

  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(page.locator(".navbar")).toHaveAttribute("data-scrolled", "");
});

test("does not navigate again when the current page link is pressed", async ({ page }) => {
  await page.goto("/es/coaching", { waitUntil: "networkidle" });
  await page.evaluate(() => {
    document.body.dataset.marker = "same-page";
    window.scrollTo(0, 800);
  });

  await page.locator('.navbar__link[href="/es/coaching"]').click();

  // Si hubiera navegado, el cuerpo de la página se habría sustituido y la marca se perdería
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.evaluate(() => document.body.dataset.marker)).toBe("same-page");
  await expect(page).toHaveURL(/\/es\/coaching$/);
});

test("still navigates when a different section is pressed", async ({ page }) => {
  await page.goto("/es/coaching", { waitUntil: "networkidle" });
  await page.locator('.navbar__link[href="/es/team"]').click();
  await expect(page).toHaveURL(/\/es\/team$/);
});
