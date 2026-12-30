import type { GamePlayer, SubmittedGame } from "./received-game";

/** Una partida leída de su repetición. */
export interface ReplayGame extends SubmittedGame {
  /** ISO 8601. Null si la repetición no lo dice. */
  startedAt: string | null;
}

/** El tamaño y la suma de comprobación van delante de la cabecera. */
export const REPLAY_PREFIX_BYTES = 8;
/** Una cabecera normal ocupa unos 15 KB; de ahí para arriba no es una repetición. */
export const REPLAY_HEADER_MAX_BYTES = 256 * 1024;

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Cuánto hay que leer del principio del fichero; null si no puede ser una repetición. */
export function replayHeaderBytes(prefix: Uint8Array): number | null {
  if (prefix.length < REPLAY_PREFIX_BYTES) return null;
  const total = REPLAY_PREFIX_BYTES + view(prefix).getUint32(0, true);
  return total <= REPLAY_HEADER_MAX_BYTES ? total : null;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let crc = index << 24;
  for (let bit = 0; bit < 8; bit++) crc = crc < 0 ? (crc << 1) ^ 0x04c11db7 : crc << 1;
  return crc;
});
const CRC_SEED = 0x10340dfe;

/** La suma que calcula Rocket League: con un byte cambiado o cortado ya no coincide. */
export function replayChecksum(bytes: Uint8Array): number {
  let crc = CRC_SEED;
  for (const byte of bytes) crc = (crc << 8) ^ CRC_TABLE[byte ^ (crc >>> 24)]!;
  return ~crc >>> 0;
}

type Value = string | number | boolean | Properties | Properties[] | null;
interface Properties {
  [name: string]: Value;
}

const MAX_DEPTH = 8;
const MAX_TEXT = 4096;

/** Lee las propiedades de Unreal de la cabecera. Lanza si algo no cuadra. */
class HeaderReader {
  private position = 0;
  private data: DataView;
  /** Hasta dónde se puede leer: el final de la lista en la que se está, o de la cabecera. */
  private limit: number;

  constructor(private bytes: Uint8Array) {
    this.data = view(bytes);
    this.limit = bytes.length;
  }

  skip(count: number) {
    this.position += count;
  }

  private int(): number {
    const value = this.data.getInt32(this.position, true);
    this.position += 4;
    return value;
  }

  /** Con longitud negativa va en UTF-16. Acaba en un carácter nulo. */
  text(): string {
    const length = this.int();
    const size = length < 0 ? -length * 2 : length;
    if (size > MAX_TEXT || this.position + size > this.limit) throw new RangeError("text");
    const raw = this.bytes.subarray(this.position, this.position + size);
    this.position += size;
    return new TextDecoder(length < 0 ? "utf-16le" : "windows-1252")
      .decode(raw)
      .replace(/\0+$/, "");
  }

  properties(depth = 0): Properties {
    if (depth > MAX_DEPTH) throw new RangeError("depth");
    const found: Properties = Object.create(null) as Properties;
    for (;;) {
      const name = this.text();
      if (name === "None") return found;
      const type = this.text();
      const size = this.int();
      this.skip(4);
      if (size < 0) throw new RangeError("size");
      found[name] = this.value(type, size, depth);
    }
  }

  private value(type: string, size: number, depth: number): Value {
    switch (type) {
      case "IntProperty":
        return this.int();
      case "BoolProperty": {
        const value = this.data.getUint8(this.position) !== 0;
        this.skip(1);
        return value;
      }
      case "StrProperty":
      case "NameProperty":
        return this.text();
      case "QWordProperty": {
        const value = this.data.getBigUint64(this.position, true).toString();
        this.skip(8);
        return value;
      }
      case "ByteProperty": {
        if (this.text() !== "None") return this.text();
        const value = this.data.getUint8(this.position);
        this.skip(1);
        return value;
      }
      case "StructProperty":
        this.text();
        return this.properties(depth + 1);
      case "ArrayProperty": {
        const outer = this.limit;
        const end = this.position + size;
        if (end > outer) throw new RangeError("list");
        // Sin salirse de la lista: si no, el fichero podría hacer leer lo mismo una y otra vez
        this.limit = end;
        const count = this.int();
        // Las demás listas (goles, momentos) no hacen falta y no siempre son propiedades
        const isPlayers = count > 0 && count <= 64 && this.isPropertyList();
        const items = isPlayers
          ? Array.from({ length: count }, () => this.properties(depth + 1))
          : null;
        if (this.position > end) throw new RangeError("list");
        this.position = end;
        this.limit = outer;
        return items;
      }
      default:
        this.skip(size);
        return null;
    }
  }

  private isPropertyList(): boolean {
    const start = this.position;
    try {
      this.text();
      return this.text().endsWith("Property");
    } catch {
      return false;
    } finally {
      this.position = start;
    }
  }
}

const count = (value: Value | undefined): number =>
  typeof value === "number" && value > 0 ? value : 0;
const text = (value: Value | undefined): string => (typeof value === "string" ? value : "");

/** La cuenta como la nombra el juego en directo (`Steam|…|0`): reconoce al jugador en los dos. */
function accountOf(player: Properties): string | null {
  const platform = text(player.Platform).replace(/^OnlinePlatform_/, "");
  const id = player.PlayerID;
  const epic = id && typeof id === "object" && !Array.isArray(id) ? text(id.EpicAccountId) : "";
  const uid = platform === "Epic" && epic ? epic : text(player.OnlineID);
  return platform && platform !== "Unknown" && uid && uid !== "0" ? `${platform}|${uid}|0` : null;
}

function toPlayer(player: Properties): Omit<GamePlayer, "position"> | null {
  // Quien solo mira lleva -1
  if (player.Team !== 0 && player.Team !== 1 && player.Team !== undefined) return null;
  return {
    side: player.Team === 1 ? "orange" : "blue",
    name: text(player.Name).trim() || "?",
    account: accountOf(player),
    score: count(player.Score),
    goals: count(player.Goals),
    assists: count(player.Assists),
    saves: count(player.Saves),
    shots: count(player.Shots),
    demos: 0,
  };
}

/**
 * La partida que cuenta la cabecera de una repetición: el marcador final y los números de cada
 * jugador. Null si está cortada o cambiada, o si la partida no llegó a tener ganador.
 */
export function readReplayHeader(bytes: Uint8Array): ReplayGame | null {
  const total = replayHeaderBytes(bytes);
  if (total === null || bytes.length < total) return null;
  const header = bytes.subarray(REPLAY_PREFIX_BYTES, total);
  if (replayChecksum(header) !== view(bytes).getUint32(4, true)) return null;
  let properties: Properties;
  try {
    const reader = new HeaderReader(header);
    // Versión del motor, del juego y de red
    reader.skip(12);
    if (!reader.text().startsWith("TAGame.Replay_")) return null;
    properties = reader.properties();
  } catch {
    return null;
  }
  const goals = { blue: count(properties.Team0Score), orange: count(properties.Team1Score) };
  const players = Array.isArray(properties.PlayerStats)
    ? properties.PlayerStats.flatMap((item) => toPlayer(item) ?? [])
    : [];
  if (goals.blue === goals.orange || players.length === 0 || players.length > 16) return null;
  const epoch = Number(properties.MatchStartEpoch);
  return {
    guid: text(properties.MatchGUID) || text(properties.MatchGuid) || text(properties.Id),
    teamNames: { blue: "", orange: "" },
    goals,
    winner: goals.blue > goals.orange ? "blue" : "orange",
    // La cabecera no lo dice
    isOvertime: false,
    startedAt: epoch > 0 ? new Date(epoch * 1000).toISOString() : null,
    players: players.map((player, position) => ({ ...player, position })),
  };
}
