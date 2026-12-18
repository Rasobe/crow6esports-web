import { expect, test } from "@playwright/test";
import { requireLocalSupabase } from "./support/db-test";
import { createPlayer, unique } from "./support/supabase";
import { createFinishedSoloTournament } from "./support/tournaments";

requireLocalSupabase();

test("a public tournament is offered to search engines and assistants as a sports event", async ({
  page,
  request,
}) => {
  const players = [await createPlayer(unique("Ana")), await createPlayer(unique("Bea"))] as const;
  const tournament = await createFinishedSoloTournament(players);
  const url = `https://crow6esports.com/es/tournaments/${tournament.slug}`;

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain(`<loc>${url}</loc>`);
  expect(sitemap).toContain("<loc>https://crow6esports.com/es/tournaments</loc>");

  const llms = await (await request.get("/llms.txt")).text();
  expect(llms).toContain(`- [${tournament.name}](${url}): 1v1 · `);

  await page.goto(`/es/tournaments/${tournament.slug}`);
  const graphs = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? "{}")));
  const event = graphs.find((data) => data["@type"] === "SportsEvent");
  expect(event).toMatchObject({
    name: tournament.name,
    url,
    location: { "@type": "VirtualLocation", url },
    competitor: expect.arrayContaining(
      players.map(({ name }) => ({ "@type": "SportsTeam", name })),
    ),
  });
  expect(new Date(event.startDate).getTime()).toBe(new Date(tournament.startsAt).getTime());
  expect(event.endDate).toBeTruthy();
  expect(event.image).toEqual([expect.stringContaining("/api/tournaments/podium-image?s=")]);
  expect(graphs.some((data) => data["@type"] === "BreadcrumbList")).toBe(true);
});
