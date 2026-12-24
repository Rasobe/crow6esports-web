import { describe, expect, it, vi } from "vitest";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import { createTournamentLogoUploadHandler } from "./tournament-logo-handlers";
import { toTournamentLogo } from "./tournament-logo.supabase-store";

const ORIGIN = "https://crow6esports.com";

/** Los primeros bytes de un PNG: la firma y las medidas de la cabecera. */
function png(width: number, height: number) {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return new Blob([bytes], { type: "image/png" });
}

function setup() {
  const updateLogo = vi.fn().mockResolvedValue(undefined);
  const removeSponsor = vi.fn().mockResolvedValue(undefined);
  const save = vi.fn().mockResolvedValue(undefined);
  const repository = {
    findBySlug: vi.fn().mockResolvedValue({ id: "t1", slug: "copa" }),
    updateLogo,
    removeSponsor,
  } as unknown as TournamentAdminRepository;
  let files = 0;
  const handle = createTournamentLogoUploadHandler({
    getRepository: () => repository,
    getStore: () => ({ save, read: vi.fn() }),
    createFileName: () => `${++files}.png`,
  });
  const send = async (fields: Record<string, string | Blob>, origin = ORIGIN) => {
    const body = new FormData();
    for (const [name, value] of Object.entries(fields)) body.set(name, value);
    const url = `${ORIGIN}/api/admin/tournaments/logo/copa`;
    const response = await handle(
      new Request(url, { method: "POST", headers: { origin }, body }),
      "copa",
    );
    return { status: response.status, location: response.headers.get("Location") };
  };
  return { send, save, updateLogo, removeSponsor };
}

const SPONSORED = {
  logo: png(1000, 667),
  sponsorLogo: png(620, 90),
  composed: png(1000, 800),
  sponsorName: " Marca ",
};

describe("tournament logo upload", () => {
  it("saves the logo on its own", async () => {
    const { send, updateLogo } = setup();
    const { location } = await send({ logo: png(1000, 667), sponsorLogo: new Blob([]) });
    expect(location).toBe("/admin/tournaments/copa?saved=1#logo");
    expect(updateLogo).toHaveBeenCalledWith("t1", { logo: "1.png", sponsor: null });
  });

  it("saves the sponsor together with the image that carries it", async () => {
    const { send, save, updateLogo } = setup();
    await send(SPONSORED);
    expect(save).toHaveBeenCalledTimes(3);
    expect(updateLogo).toHaveBeenCalledWith("t1", {
      logo: "1.png",
      sponsor: { name: "Marca", logo: "2.png", composed: "3.png" },
    });
  });

  it.each([
    ["a brand that is not inside the logo", { composed: new Blob([]) }],
    ["a brand without a name", { sponsorName: " " }],
    ["a brand without the tournament logo", { logo: new Blob([]) }],
    ["an image that is too big", { logo: png(4000, 3000) }],
    ["a file that is not an image", { logo: new Blob(["<svg/>"]) }],
  ])("rejects %s", async (_, change) => {
    const { send, save, updateLogo } = setup();
    const { location } = await send({ ...SPONSORED, ...change });
    expect(location).toContain("error=invalid_logo");
    expect(save).not.toHaveBeenCalled();
    expect(updateLogo).not.toHaveBeenCalled();
  });

  it("removes the sponsor, or everything, in one click", async () => {
    const { send, updateLogo, removeSponsor } = setup();
    await send({ intent: "remove_sponsor" });
    expect(removeSponsor).toHaveBeenCalledWith("t1");
    expect(updateLogo).not.toHaveBeenCalled();
    await send({ intent: "remove_logo" });
    expect(updateLogo).toHaveBeenCalledWith("t1", null);
  });

  it("refuses a form sent from another site", async () => {
    const { send, removeSponsor } = setup();
    expect((await send({ intent: "remove_sponsor" }, "https://evil.test")).status).toBe(403);
    expect(removeSponsor).not.toHaveBeenCalled();
  });
});

describe("toTournamentLogo", () => {
  it("shows the public the image with the brand inside", () => {
    const row = { logo_file: "a.png", sponsor_name: "Marca" };
    expect(
      toTournamentLogo({ ...row, sponsor_logo_file: "b.png", sponsored_logo_file: "c.png" }),
    ).toEqual({
      url: "/api/tournaments/logos/c.png",
      baseUrl: "/api/tournaments/logos/a.png",
      sponsor: { name: "Marca", logoUrl: "/api/tournaments/logos/b.png" },
    });
  });

  it("is null without a logo, also before the migration", () => {
    expect(toTournamentLogo({ logo_file: null })).toBeNull();
    expect(toTournamentLogo({})).toBeNull();
  });
});
