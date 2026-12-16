import { describe, expect, it, vi } from "vitest";
import { ChatError, type ChatReport, type PlayerMatchChat } from "@/domain/tournaments/match-chat";
import { listChat, reportChat, sendChat } from "./chat-handlers";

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
  send: vi.fn(async () => {}),
  report: vi.fn(async () => REPORT),
  ...overrides,
});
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
    expect((await sendChat(post(" hola "), chat)).status).toBe(204);
    expect(chat.send).toHaveBeenCalledWith(MATCH, "hola");
    expect((await sendChat(post("hola", "https://malo.test"), chat)).status).toBe(403);
    expect((await sendChat(post("  "), chat)).status).toBe(400);
    expect((await sendChat(post("a".repeat(501)), chat)).status).toBe(400);
    expect(chat.send).toHaveBeenCalledOnce();
  });

  it("dice si no juega ese partido o va demasiado rápido", async () => {
    const reject = (code: "not_in_match" | "too_fast") => async () => {
      throw new ChatError(code);
    };
    const list = await listChat(get(`match=${MATCH}`), setup({ list: reject("not_in_match") }));
    expect(list.status).toBe(403);
    expect((await sendChat(post("hola"), setup({ send: reject("too_fast") }))).status).toBe(429);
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
