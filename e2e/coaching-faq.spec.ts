import { expect, test } from "@playwright/test";

test("the FAQ title never covers the help card while scrolling", async ({ page }) => {
  // La animación de entrada desplaza las cajas y falsearía la medida
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto("/es/coaching", { waitUntil: "networkidle" });

  const gaps = await page.evaluate(async () => {
    const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    const section = box(".coaching-faq");
    const start = section.top + window.scrollY - window.innerHeight;
    const end = section.bottom + window.scrollY;
    const measured: number[] = [];

    for (let y = start; y <= end; y += 40) {
      window.scrollTo({ top: y, behavior: "instant" });
      await new Promise(requestAnimationFrame);
      measured.push(box(".coaching-faq__help").top - box(".coaching-faq__title").bottom);
    }
    return measured;
  });

  expect(gaps.length).toBeGreaterThan(10);
  expect(Math.min(...gaps)).toBeGreaterThan(0);
});
