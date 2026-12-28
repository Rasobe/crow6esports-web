import { describe, expect, it, vi } from "vitest";
import { ChatError, type ChatReport, type PlayerMatchChat } from "@/domain/tournaments/match-chat";
import { listChat, readChatFile, reportChat, sendChat } from "./chat-handlers";

const ORIGIN = "https://crow6.test";
const MATCH = "0b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f";
const REPORT: ChatReport = {
  isFirst: true,
  tournamentName: "Copa *Crow*",
  tournamentSlug: "copa",
  matchId: MATCH,
  author: "Rival",
};
const setup = (overrides: Partial<PlayerMatchChat> = {}) => ({
  list: vi.fn(async () => []),
  checkCanAttach: vi.fn(async () => {}),
  send: vi.fn(async () => {}),
  report: vi.fn(async () => REPORT),
  canReadFile: vi.fn(async () => true),
  ...overrides,
});
const storage = () => ({
  save: vi.fn(async () => {}),
  remove: vi.fn(async () => {}),
  read: vi.fn(async () => new Blob(["x"])),
  removeForMatch: vi.fn(async () => 0),
});
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0]);
const postFile = (bytes: Uint8Array<ArrayBuffer>, body = "") => {
  const form = new FormData();
  form.set("match", MATCH);
  form.set("body", body);
  form.set("file", new File([bytes], "prueba.jpg"));
  return new Request(`${ORIGIN}/api/tournaments/chat`, {
    method: "POST",
    headers: { origin: ORIGIN },
    body: form,
  });
};
const get = (query: string) => new Request(`${ORIGIN}/api/tournaments/chat?${query}`);
const post = (body: string, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/tournaments/chat`, {
    method: "POST",
    headers: { origin },
    body: new URLSearchParams({ match: MATCH, body }),
  });

describe("chat del partido", () => {
  it("devuelve los mensajes desde el último visto", async () => {
    const chat = setup();
    const response = await listChat(get(`match=${MATCH}&after=7`), chat);
    expect(await response.json()).toEqual({ messages: [] });
    expect(chat.list).toHaveBeenCalledWith(MATCH, 7);
    expect((await listChat(get("match=x"), chat)).status).toBe(400);
    expect((await listChat(get(`match=${MATCH}`), null)).status).toBe(401);
  });

  it("envía solo desde la web, sin mensajes vacíos ni demasiado largos", async () => {
    const chat = setup();
    expect((await sendChat(post(" hola "), chat, storage)).status).toBe(204);
    expect(chat.send).toHaveBeenCalledWith(MATCH, "hola", null);
    expect((await sendChat(post("hola", "https://malo.test"), chat, storage)).status).toBe(403);
    expect((await sendChat(post("  "), chat, storage)).status).toBe(400);
    expect((await sendChat(post("a".repeat(501)), chat, storage)).status).toBe(400);
    expect(chat.send).toHaveBeenCalledOnce();
  });

  it("dice si no juega ese partido o va demasiado rápido", async () => {
    const reject = (code: "not_in_match" | "too_fast") => async () => {
      throw new ChatError(code);
    };
    const list = await listChat(get(`match=${MATCH}`), setup({ list: reject("not_in_match") }));
    expect(list.status).toBe(403);
    expect(
      (await sendChat(post("hola"), setup({ send: reject("too_fast") }), storage)).status,
    ).toBe(429);
  });
});

describe("pruebas en el chat", () => {
  it("guarda la prueba y la manda, aunque no lleve texto", async () => {
    const chat = setup();
    const files = storage();
    expect((await sendChat(postFile(JPEG), chat, () => files)).status).toBe(204);
    const name = expect.stringMatching(new RegExp(`^${MATCH}-chat-[0-9a-f-]{36}\\.jpg$`));
    expect(files.save).toHaveBeenCalledWith(name, JPEG, "image/jpeg");
    expect(chat.send).toHaveBeenCalledWith(MATCH, "", name);
  });

  it("no guarda nada si el archivo no vale, no juega el partido o ha llegado al máximo", async () => {
    const files = storage();
    const invalid = await sendChat(postFile(new Uint8Array([1, 2])), setup(), () => files);
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toEqual({ error: "invalid_file" });
    const refuse = (code: "not_in_match" | "file_limit") =>
      setup({
        checkCanAttach: async () => {
          throw new ChatError(code);
        },
      });
    const outsider = await sendChat(postFile(JPEG), refuse("not_in_match"), () => files);
    expect(outsider.status).toBe(403);
    const full = await sendChat(postFile(JPEG), refuse("file_limit"), () => files);
    expect(full.status).toBe(409);
    expect(await full.json()).toEqual({ error: "file_limit" });
    expect(files.save).not.toHaveBeenCalled();
  });

  it("borra la prueba si el mensaje no llega a salir", async () => {
    const files = storage();
    const muted = setup({
      send: async () => {
        throw new ChatError("muted");
      },
    });
    expect((await sendChat(postFile(JPEG), muted, () => files)).status).toBe(403);
    expect(files.remove).toHaveBeenCalledOnce();
  });

  it("solo la abre quien puede leer ese mensaje", async () => {
    const files = storage();
    const name = `${MATCH}-chat-${MATCH}.jpg`;
    expect((await readChatFile(name, setup(), () => files)).status).toBe(200);
    const denied = setup({ canReadFile: async () => false });
    expect((await readChatFile(name, denied, () => files)).status).toBe(404);
    expect((await readChatFile(name, null, () => files)).status).toBe(401);
    expect(files.read).toHaveBeenCalledOnce();
  });
});

describe("reportar un mensaje", () => {
  const report = (message: string, origin = ORIGIN) =>
    new Request(`${ORIGIN}/api/tournaments/chat-report`, {
      method: "POST",
      headers: { origin },
      body: new URLSearchParams({ message }),
    });
  const notifier = () => {
    const publish = vi.fn(async () => {});
    return {
      publish,
      deps: { getStaffNotifier: () => ({ publish }), runInBackground: vi.fn() },
    };
  };

  it("avisa al staff con el primer reporte, sin el texto del mensaje", async () => {
    const chat = setup();
    const { publish, deps } = notifier();
    expect((await reportChat(report("12"), chat, deps)).status).toBe(204);
    expect(chat.report).toHaveBeenCalledWith(12);
    const [[text]] = publish.mock.calls as unknown as [[string]];
    expect(text).toContain("Copa \\*Crow\\*");
    expect(text).toContain(`${ORIGIN}/admin/tournaments/copa#moderacion`);
    expect(deps.runInBackground).toHaveBeenCalledOnce();
  });

  it("no vuelve a avisar si ya estaba reportado", async () => {
    const { publish, deps } = notifier();
    const chat = setup({ report: vi.fn(async () => ({ ...REPORT, isFirst: false })) });
    expect((await reportChat(report("12"), chat, deps)).status).toBe(204);
    expect(publish).not.toHaveBeenCalled();
  });

  it("rechaza otro origen, ids no válidos y mensajes propios", async () => {
    const { deps } = notifier();
    const chat = setup({
      report: vi.fn(async () => {
        throw new ChatError("not_reportable");
      }),
    });
    expect((await reportChat(report("12", "https://malo.test"), chat, deps)).status).toBe(403);
    expect((await reportChat(report("x"), chat, deps)).status).toBe(400);
    expect((await reportChat(report("12"), null, deps)).status).toBe(401);
    expect((await reportChat(report("12"), chat, deps)).status).toBe(409);
  });
});
