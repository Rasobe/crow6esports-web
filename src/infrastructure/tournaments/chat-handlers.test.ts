import { describe, expect, it, vi } from "vitest";
import { ChatError, type MatchChat } from "@/domain/tournaments/match-chat";
import { listChat, sendChat } from "./chat-handlers";

const ORIGIN = "https://crow6.test";
const MATCH = "0b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f";
const setup = (overrides: Partial<MatchChat> = {}) => ({
  list: vi.fn(async () => []),
  send: vi.fn(async () => {}),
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
