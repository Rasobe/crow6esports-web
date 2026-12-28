import { devices, expect, test } from "@playwright/test";

const { viewport, userAgent, isMobile, hasTouch } = devices["Pixel 7"];
test.use({ viewport, userAgent, isMobile, hasTouch });

// Cada petición guarda la clave de esa entrada: una segunda (la precarga del router) deja la
// vuelta sin la clave buena y el jugador se queda sin sesión
for (const provider of ["discord", "google"]) {
  test(`asks for the ${provider} sign-in only once when tapping its button`, async ({ page }) => {
    const path = `/api/pickem/auth/${provider}`;
    const requests: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === path) requests.push(request.url());
    });
    // Un 204 no cambia de página: da tiempo a que salga la precarga
    await page.route(`**${path}?*`, (route) => route.fulfill({ status: 204 }));

    await page.goto("/es/sign-in?next=/es/account");
    await page.waitForLoadState("networkidle");
    await page.locator(`.provider-button--${provider}`).tap({ noWaitAfter: true });
    await expect.poll(() => requests.length).toBeGreaterThan(0);
    // La precarga espera 80 ms tras el toque
    await page.waitForTimeout(500);

    expect(requests).toHaveLength(1);
  });
}
