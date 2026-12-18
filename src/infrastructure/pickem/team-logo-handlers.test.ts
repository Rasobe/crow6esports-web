import { describe, expect, it, vi } from "vitest";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type { TeamLogoStore } from "@/domain/pickem/team-logo";
import {
  createSmallLogoHandler,
  createTeamLogoHandler,
  createTeamLogoUploadHandler,
} from "./team-logo-handlers";

const TEAM_ID = "0647c4bf-75c6-4e20-bb83-7135562aa65e";
const ORIGIN = "https://crow6esports.com";

/** Los primeros bytes de un PNG: la firma y las medidas de la cabecera. */
function png(width: number, height: number) {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

function setup() {
  const updateTeamLogo = vi.fn().mockResolvedValue(undefined);
  const save = vi.fn().mockResolvedValue(undefined);
  const repository = {
    getEventBySlug: vi.fn().mockResolvedValue({ id: "event" }),
    listTeams: vi.fn().mockResolvedValue([{ id: TEAM_ID }]),
    updateTeamLogo,
  } as unknown as PickemRepository;
  const store: TeamLogoStore = { save, read: vi.fn().mockResolvedValue(null) };
  const upload = createTeamLogoUploadHandler({
    getRepository: () => repository,
    getStore: () => store,
    now: () => 42,
  });
  return { upload, store, save, updateTeamLogo };
}

function request(bytes: Uint8Array<ArrayBuffer>, origin = ORIGIN, small?: Uint8Array<ArrayBuffer>) {
  const body = new FormData();
  body.set("slug", "kickoff");
  body.set("teamId", TEAM_ID);
  body.set("logo", new Blob([bytes], { type: "image/png" }), "logo.png");
  if (small) body.set("logoSmall", new Blob([small]), "logo-small");
  return new Request(`${ORIGIN}/api/admin/pickem/logo`, {
    method: "POST",
    headers: { origin },
    body,
  });
}

describe("team logo upload", () => {
  it("stores a 256x256 PNG and points the team to it", async () => {
    const { upload, save, updateTeamLogo } = setup();

    const response = await upload(request(png(256, 256)));

    expect(response.headers.get("Location")).toContain("saved=1");
    expect(save.mock.calls[0]![0]).toBe(`${TEAM_ID}-42.png`);
    expect(updateTeamLogo).toHaveBeenCalledWith(TEAM_ID, `/api/pickem/logos/${TEAM_ID}-42.png`);
  });

  it("keeps the small copy next to the logo, and skips one of the wrong size", async () => {
    const { upload, save } = setup();

    await upload(request(png(256, 256), ORIGIN, png(96, 96)));
    expect(save.mock.calls.map(([name]) => name)).toEqual([
      `${TEAM_ID}-42.png`,
      `${TEAM_ID}-42-96.webp`,
    ]);

    save.mockClear();
    const response = await upload(request(png(256, 256), ORIGIN, png(128, 128)));
    expect(response.headers.get("Location")).toContain("saved=1");
    expect(save.mock.calls.map(([name]) => name)).toEqual([`${TEAM_ID}-42.png`]);
  });

  it("saves the logo even if its small copy cannot be stored", async () => {
    const { upload, save, updateTeamLogo } = setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    save.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("mime type"));

    const response = await upload(request(png(256, 256), ORIGIN, png(96, 96)));

    expect(response.headers.get("Location")).toContain("saved=1");
    expect(updateTeamLogo).toHaveBeenCalled();
  });

  it("rejects another size or a file that is not a PNG", async () => {
    const { upload, save } = setup();

    for (const bytes of [png(512, 512), new Uint8Array(100)]) {
      const response = await upload(request(bytes));
      expect(response.headers.get("Location")).toContain("error=invalid_logo");
    }
    expect(save).not.toHaveBeenCalled();
  });

  it("only accepts uploads from the site itself", async () => {
    const { upload } = setup();

    expect((await upload(request(png(256, 256), "https://evil.example"))).status).toBe(403);
  });
});

describe("team logo download", () => {
  it("answers 404 for unknown or odd file names", async () => {
    const { store } = setup();
    const read = createTeamLogoHandler(() => store);

    expect((await read("../secret.png")).status).toBe(404);
    expect((await read(`${TEAM_ID}-1.png`)).status).toBe(404);
  });
});

describe("small copy of an uploaded logo", () => {
  function smallSetup(logoUrl: string | null) {
    const save = vi.fn().mockResolvedValue(undefined);
    const repository = {
      getEventBySlug: vi.fn().mockResolvedValue({ id: "event" }),
      listTeams: vi.fn().mockResolvedValue([{ id: TEAM_ID, logoUrl }]),
    } as unknown as PickemRepository;
    const handle = createSmallLogoHandler({
      getRepository: () => repository,
      getStore: () => ({ save, read: vi.fn() }),
    });
    return { handle, save };
  }

  function smallRequest(bytes: Uint8Array<ArrayBuffer>, origin = ORIGIN) {
    const body = new FormData();
    body.set("slug", "kickoff");
    body.set("teamId", TEAM_ID);
    body.set("logoSmall", new Blob([bytes]), "logo-small");
    return new Request(`${ORIGIN}/api/admin/pickem/logo-small`, {
      method: "POST",
      headers: { origin },
      body,
    });
  }

  it("stores it next to the logo of the team, replacing an older copy", async () => {
    const { handle, save } = smallSetup(`/api/pickem/logos/${TEAM_ID}-7.png`);

    const response = await handle(smallRequest(png(96, 96)));

    expect(response.status).toBe(200);
    expect(save).toHaveBeenCalledWith(`${TEAM_ID}-7-96.webp`, expect.any(Uint8Array), {
      replace: true,
    });
  });

  it("refuses teams without an uploaded logo, wrong sizes and other sites", async () => {
    const external = smallSetup("https://example.com/logo.png");
    expect((await external.handle(smallRequest(png(96, 96)))).status).toBe(404);
    expect((await smallSetup(null).handle(smallRequest(png(96, 96)))).status).toBe(404);

    const { handle, save } = smallSetup(`/api/pickem/logos/${TEAM_ID}-7.png`);
    expect((await handle(smallRequest(png(256, 256)))).status).toBe(400);
    expect((await handle(smallRequest(png(96, 96), "https://evil.example"))).status).toBe(403);
    expect(save).not.toHaveBeenCalled();
  });
});
