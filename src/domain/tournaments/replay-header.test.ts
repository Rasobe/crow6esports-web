import { describe, expect, it, vi } from "vitest";
import { readReplayHeader, replayChecksum, replayHeaderBytes } from "./replay-header";
import { fakeReplay } from "./replay-header.fixtures";

const PLAYERS = [
  { name: "Ana", team: 0, goals: 2, shots: 4, score: 500, steamId: "76561190000000001" },
  { name: "Kツ Beto", team: 1, saves: 3 },
  { name: "Mirón", team: -1 },
] as const;

describe("readReplayHeader", () => {
  it("reads the score and what each player did, without the spectators", () => {
    const game = readReplayHeader(fakeReplay({ blue: 2, orange: 0, players: PLAYERS }));
    expect(game).toMatchObject({
      guid: "A1B2",
      goals: { blue: 2, orange: 0 },
      winner: "blue",
      startedAt: "2027-03-06T18:00:00.000Z",
    });
    expect(game?.players).toMatchObject([
      { position: 0, side: "blue", name: "Ana", account: "Steam|76561190000000001|0", goals: 2 },
      { position: 1, side: "orange", name: "Kツ Beto", account: null, saves: 3 },
    ]);
  });

  it("only needs the start of the file", () => {
    const replay = fakeReplay({ blue: 1, orange: 3, players: PLAYERS });
    const size = replayHeaderBytes(replay.subarray(0, 8))!;
    expect(size).toBeLessThan(replay.length);
    expect(readReplayHeader(replay.subarray(0, size))?.winner).toBe("orange");
  });

  it("rejects a cut or changed file, one that is not a replay and a game without a winner", () => {
    const replay = fakeReplay({ blue: 2, orange: 0, players: PLAYERS });
    expect(readReplayHeader(replay.subarray(0, 200))).toBeNull();
    const changed = replay.slice();
    changed[120]! ^= 1;
    expect(readReplayHeader(changed)).toBeNull();
    expect(readReplayHeader(new TextEncoder().encode("not a replay at all"))).toBeNull();
    expect(readReplayHeader(new Uint8Array())).toBeNull();
    expect(readReplayHeader(fakeReplay({ blue: 1, orange: 1, players: PLAYERS }))).toBeNull();
    expect(readReplayHeader(fakeReplay({ blue: 1, orange: 0, players: [] }))).toBeNull();
  });

  it("never reads the same bytes twice, however the file nests its lists", () => {
    const int = (value: number) => new Uint8Array(new Int32Array([value]).buffer);
    const str = (value: string) => [int(value.length + 1), new TextEncoder().encode(`${value}\0`)];
    const property = (name: string, type: string, value: number) => [
      ...str(name),
      ...str(type),
      int(4),
      int(0),
      int(value),
    ];
    // Cada lista dice ocupar 4 bytes, así que lo de detrás se volvería a leer al salir de ella
    const lists = Array.from({ length: 8 }, (_, index) =>
      property(`List${index}`, "ArrayProperty", 1),
    );
    const filler = Array.from({ length: 6000 }, () => property("x", "IntProperty", 1));
    const parts = [new Uint8Array(12), ...str("TAGame.Replay_Soccar_TA")];
    parts.push(...lists.flat(), ...filler.flat(), ...str("None"));
    const header = new Uint8Array(Buffer.concat(parts));
    const checksum = new Uint8Array(new Uint32Array([replayChecksum(header)]).buffer);
    const file = new Uint8Array(Buffer.concat([int(header.length), checksum, header]));

    const decode = vi.spyOn(TextDecoder.prototype, "decode");
    expect(readReplayHeader(file)).toBeNull();
    expect(decode.mock.calls.length).toBeLessThan(2 * 2 * (lists.length + filler.length));
    decode.mockRestore();
  });
});
