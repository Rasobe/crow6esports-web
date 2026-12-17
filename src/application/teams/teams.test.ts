import { describe, expect, it, vi } from "vitest";
import { LOGO_SIZE } from "@/domain/pickem/team-logo";
import { TeamWriteError, type Team } from "@/domain/teams/team";
import type { TeamAccount, TeamDirectory, TeamLogoFiles } from "@/domain/teams/team.repository";
import {
  createTeam,
  getTeamPage,
  joinTeam,
  previewInvite,
  runMemberAction,
  updateTeam,
  uploadTeamLogo,
} from "./teams";

const TEAM_ID = "0b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f";
const INVITE = "aaaabbbbccccdddd";

function fakeAccount(overrides: Partial<TeamAccount> = {}): TeamAccount {
  return {
    listMine: vi.fn(async () => []),
    create: vi.fn(async () => TEAM_ID),
    update: vi.fn(async () => undefined),
    setLogo: vi.fn(async () => undefined),
    inviteToken: vi.fn(async () => INVITE),
    regenerateInvite: vi.fn(async () => INVITE),
    join: vi.fn(async () => TEAM_ID),
    leave: vi.fn(async () => undefined),
    removeMember: vi.fn(async () => undefined),
    transferCaptain: vi.fn(async () => undefined),
    setManager: vi.fn(async () => undefined),
    setPlays: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    ...overrides,
  };
}

const team: Team = {
  id: TEAM_ID,
  name: "Kraken",
  tag: "KRK",
  logoUrl: null,
  members: [
    {
      publicId: "mako01",
      displayName: "Mako",
      avatarUrl: null,
      role: "owner",
      plays: true,
      joinedAt: "",
      ranks: [],
      rankStatus: null,
    },
    {
      publicId: "tidal1",
      displayName: "Tidal",
      avatarUrl: null,
      role: "member",
      plays: true,
      joinedAt: "",
      ranks: [],
      rankStatus: null,
    },
  ],
};

const directory: TeamDirectory = {
  findById: async (id) => (id === TEAM_ID ? team : null),
  previewInvite: async () => ({
    id: TEAM_ID,
    name: "Kraken",
    tag: "KRK",
    logoUrl: null,
    members: 2,
  }),
  listForPlayer: async () => [],
};

function png(size = LOGO_SIZE): Uint8Array {
  const bytes = new Uint8Array(64);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, size);
  view.setUint32(20, size);
  return bytes;
}

describe("createTeam", () => {
  it("valida antes de escribir y devuelve el id", async () => {
    const account = fakeAccount();
    expect(await createTeam(account, { name: " Kraken ", tag: "krk" })).toEqual({
      ok: true,
      value: TEAM_ID,
    });
    expect(account.create).toHaveBeenCalledWith({ name: "Kraken", tag: "KRK" });
  });

  it("no escribe si el borrador no vale", async () => {
    const account = fakeAccount();
    expect(await createTeam(account, { name: "K", tag: "KRK" })).toEqual({
      ok: false,
      error: "invalid_name",
    });
    expect(account.create).not.toHaveBeenCalled();
  });

  it("traduce los rechazos de la base de datos", async () => {
    const account = fakeAccount({
      create: async () => {
        throw new TeamWriteError("name_taken");
      },
    });
    expect(await createTeam(account, { name: "Kraken", tag: "KRK" })).toEqual({
      ok: false,
      error: "name_taken",
    });
  });

  it("deja pasar los fallos inesperados", async () => {
    const account = fakeAccount({
      create: async () => {
        throw new Error("network");
      },
    });
    await expect(createTeam(account, { name: "Kraken", tag: "KRK" })).rejects.toThrow("network");
  });
});

it("updateTeam rechaza ids mal formados", async () => {
  expect(await updateTeam(fakeAccount(), "x", { name: "Kraken", tag: "KRK" })).toEqual({
    ok: false,
    error: "not_found",
  });
});

describe("joinTeam", () => {
  it("rechaza tokens mal formados sin preguntar a la base de datos", async () => {
    const account = fakeAccount();
    expect(await joinTeam(account, "bad")).toEqual({ ok: false, error: "invalid_invite" });
    expect(account.join).not.toHaveBeenCalled();
  });

  it("devuelve el equipo al unirse", async () => {
    expect(await joinTeam(fakeAccount(), INVITE)).toEqual({ ok: true, value: TEAM_ID });
  });
});

it("runMemberAction traduce los cambios de rol", async () => {
  const account = fakeAccount();
  await runMemberAction(account, "make_manager", TEAM_ID, "tidal1");
  await runMemberAction(account, "make_staff", TEAM_ID, "tidal1");
  expect(account.setManager).toHaveBeenCalledWith(TEAM_ID, "tidal1", true);
  expect(account.setPlays).toHaveBeenCalledWith(TEAM_ID, "tidal1", false);
});

it("runMemberAction llama a la acción pedida", async () => {
  const account = fakeAccount();
  expect(await runMemberAction(account, "transfer_captain", TEAM_ID, "tidal1")).toEqual({
    ok: true,
    value: undefined,
  });
  expect(account.transferCaptain).toHaveBeenCalledWith(TEAM_ID, "tidal1");
});

describe("uploadTeamLogo", () => {
  const files = (): TeamLogoFiles => ({
    save: vi.fn(async () => undefined),
    read: async () => null,
  });

  it("solo el capitán sube el logo", async () => {
    const store = files();
    const account = fakeAccount({
      listMine: async () => [
        { id: TEAM_ID, name: "K", tag: "K1", logoUrl: null, role: "member", members: 2 },
      ],
    });
    expect(await uploadTeamLogo(account, store, TEAM_ID, png(), 1)).toEqual({
      ok: false,
      error: "not_manager",
    });
    expect(store.save).not.toHaveBeenCalled();
  });

  it("guarda el fichero y lo enlaza al equipo", async () => {
    const store = files();
    const account = fakeAccount({
      listMine: async () => [
        { id: TEAM_ID, name: "K", tag: "K1", logoUrl: null, role: "owner", members: 2 },
      ],
    });
    expect((await uploadTeamLogo(account, store, TEAM_ID, png(), 7)).ok).toBe(true);
    expect(store.save).toHaveBeenCalledWith(`${TEAM_ID}-7.png`, expect.any(Uint8Array));
    expect(account.setLogo).toHaveBeenCalledWith(TEAM_ID, `${TEAM_ID}-7.png`);
  });

  it("guarda también la copia pequeña junto al logo", async () => {
    const store = files();
    const account = fakeAccount({
      listMine: async () => [
        { id: TEAM_ID, name: "K", tag: "K1", logoUrl: null, role: "owner", members: 2 },
      ],
    });
    await uploadTeamLogo(account, store, TEAM_ID, png(), 7, png(96));
    expect(store.save).toHaveBeenCalledWith(`${TEAM_ID}-7-96.webp`, expect.any(Uint8Array));
  });

  it("rechaza imágenes que no son el PNG cuadrado esperado", async () => {
    expect(await uploadTeamLogo(fakeAccount(), files(), TEAM_ID, png(100), 1)).toEqual({
      ok: false,
      error: "invalid_logo",
    });
  });
});

describe("getTeamPage", () => {
  it("el capitán ve el enlace de invitación", async () => {
    const page = await getTeamPage(directory, fakeAccount(), TEAM_ID, "mako01");
    expect(page?.role).toBe("owner");
    expect(page?.inviteToken).toBe(INVITE);
  });

  it("un miembro no lo ve", async () => {
    const account = fakeAccount();
    const page = await getTeamPage(directory, account, TEAM_ID, "tidal1");
    expect(page?.role).toBe("member");
    expect(page?.inviteToken).toBeNull();
    expect(account.inviteToken).not.toHaveBeenCalled();
  });

  it("distingue visitante con sesión de invitado sin sesión", async () => {
    expect((await getTeamPage(directory, fakeAccount(), TEAM_ID, "other1"))?.role).toBe("visitor");
    expect((await getTeamPage(directory, null, TEAM_ID, null))?.role).toBe("guest");
  });

  it("null si el equipo no existe", async () => {
    expect(await getTeamPage(directory, null, "nope", null)).toBeNull();
  });
});

it("previewInvite no consulta con un token mal formado", async () => {
  expect(await previewInvite(directory, "bad")).toBeNull();
  expect(await previewInvite(directory, INVITE)).not.toBeNull();
});
