import { replayChecksum } from "./replay-header";

/** Una cabecera de repetición inventada, con el mismo formato que las de Rocket League. */

const int = (value: number) => {
  const bytes = Buffer.alloc(4);
  bytes.writeInt32LE(value);
  return bytes;
};
const long = (value: bigint) => {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64LE(value);
  return bytes;
};
/** En UTF-16 si lleva algo que no cabe en un byte, como hace el juego. */
const text = (value: string) =>
  [...value].every((letter) => letter.charCodeAt(0) < 256)
    ? Buffer.concat([int(value.length + 1), Buffer.from(`${value}\0`, "latin1")])
    : Buffer.concat([int(-(value.length + 1)), Buffer.from(`${value}\0`, "utf16le")]);

const property = (name: string, type: string, value: Buffer, size = value.length) =>
  Buffer.concat([text(name), text(type), int(size), int(0), value]);
const intProperty = (name: string, value: number) => property(name, "IntProperty", int(value));
const strProperty = (name: string, value: string) => property(name, "StrProperty", text(value));
const NONE = text("None");

export interface FakeReplayPlayer {
  name: string;
  /** 0 azul, 1 naranja y -1 quien solo mira. */
  team: 0 | 1 | -1;
  goals?: number;
  assists?: number;
  saves?: number;
  shots?: number;
  score?: number;
  steamId?: string;
}

export interface FakeReplay {
  guid?: string;
  startedAt?: Date;
  blue: number;
  orange: number;
  players: readonly FakeReplayPlayer[];
}

const playerBytes = (player: FakeReplayPlayer) => {
  const id = player.steamId ?? "0";
  const platform = Buffer.concat([
    text("OnlinePlatform"),
    text(player.steamId ? "OnlinePlatform_Steam" : "OnlinePlatform_Unknown"),
  ]);
  const uniqueId = Buffer.concat([property("Uid", "QWordProperty", long(BigInt(id))), NONE]);
  return Buffer.concat([
    property(
      "PlayerID",
      "StructProperty",
      Buffer.concat([text("UniqueNetId"), uniqueId]),
      uniqueId.length,
    ),
    strProperty("Name", player.name),
    property("Platform", "ByteProperty", platform),
    property("OnlineID", "QWordProperty", long(BigInt(id))),
    intProperty("Team", player.team),
    intProperty("Score", player.score ?? 100),
    intProperty("Goals", player.goals ?? 0),
    intProperty("Assists", player.assists ?? 0),
    intProperty("Saves", player.saves ?? 0),
    intProperty("Shots", player.shots ?? 0),
    property("bBot", "BoolProperty", Buffer.from([0]), 0),
    NONE,
  ]);
};

export function fakeReplay(replay: FakeReplay): Uint8Array<ArrayBuffer> {
  const { guid = "A1B2", startedAt = new Date("2027-03-06T18:00:00Z"), blue, orange } = replay;
  const start = BigInt(Math.floor(startedAt.getTime() / 1000));
  const body = Buffer.concat([
    int(868),
    int(32),
    int(10),
    text("TAGame.Replay_Soccar_TA"),
    intProperty("TeamSize", 3),
    // El juego se salta el marcador de quien no ha marcado
    ...(blue ? [intProperty("Team0Score", blue)] : []),
    ...(orange ? [intProperty("Team1Score", orange)] : []),
    // Una lista que no es de propiedades y otra vacía: hay que saltarlas
    property("Moments", "ArrayProperty", Buffer.concat([int(2), int(7), int(9)])),
    property("Goals", "ArrayProperty", int(0)),
    property("RecordFPS", "FloatProperty", Buffer.alloc(4)),
    property(
      "PlayerStats",
      "ArrayProperty",
      Buffer.concat([int(replay.players.length), ...replay.players.map(playerBytes)]),
    ),
    property("MatchType", "NameProperty", text("Private")),
    strProperty("MatchGUID", guid),
    property("MatchStartEpoch", "QWordProperty", long(start)),
    NONE,
  ]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32LE(replayChecksum(body));
  // Detrás va el resto de la partida, que no se lee
  return Uint8Array.from(Buffer.concat([int(body.length), crc, body, Buffer.alloc(64, 1)]));
}
