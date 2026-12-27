import { isRenderError, RenderError, type RenderErrorCode, type ErrorLimit } from "../errors.ts";
import type { DxfGroup } from "./reader.ts";

/** The 22 bytes that identify a binary DXF file. */
const SIGNATURE = new TextEncoder().encode("AutoCAD Binary DXF\r\n\x1a\0");

/** Check the prefix when a file can hold either text DXF or binary groups. */
export function isBinaryDxf(bytes: Uint8Array): boolean {
  return SIGNATURE.every((value, i) => bytes[i] === value);
}

/** A binary source position counts bytes from zero. It never gives a line number. */
export class DxfByteError extends RenderError {
  readonly byteOffset: number;

  constructor(code: Exclude<RenderErrorCode, "E_LIMIT"> | ErrorLimit, byteOffset: number, reason: string) {
    const message = `byte ${byteOffset}: ${reason}`;
    if (code.startsWith("E_")) super(code as Exclude<RenderErrorCode, "E_LIMIT">, message);
    else super("E_LIMIT", message, { limit: code as ErrorLimit });
    this.byteOffset = byteOffset;
  }
}

/** The shared record and entity readers carry a code offset in the line field of a binary group. */
export function atByteOffset<T>(binary: boolean, read: () => T): T {
  if (!binary) return read();
  try {
    return read();
  } catch (error) {
    if (!isRenderError(error) || error.line === undefined) throw error;
    throw new DxfByteError(error.code === "E_LIMIT" ? error.limit ?? "unregistered" : error.code, error.line, error.message.replace(/^line \d+: /, ""));
  }
}

/** Gives a function that reads one group at a time, with the same value text as the ASCII reader. */
export function binaryGroups(bytes: Uint8Array, maxGroups: number): () => DxfGroup | undefined {
  if (!isBinaryDxf(bytes)) throw new DxfByteError("E_INPUT", 0, "invalid binary DXF signature");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = SIGNATURE.length;
  // The first record starts with 0 and a non-empty name. A second zero is the high byte of a two-byte code.
  const old = bytes[offset + 1] !== 0;
  let decoder = new TextDecoder(old ? "windows-1252" : "utf-8", { fatal: true });
  let versionNext = false;
  let groups = 0;

  const take = (size: number): number => {
    const start = offset;
    if (size > bytes.length - offset) throw new DxfByteError("E_INPUT", start, "short binary DXF group");
    offset += size;
    return start;
  };

  const text = (): string => {
    const start = offset;
    while (offset < bytes.length && bytes[offset] !== 0) {
      if (++offset - start > 16384) throw new DxfByteError("unregistered", start, "DXF text exceeds the limit of 16384 bytes");
    }
    if (offset === bytes.length) throw new DxfByteError("E_INPUT", start, "missing NUL at the end of a DXF string");
    const data = bytes.subarray(start, offset++);
    try {
      return decoder.decode(data);
    } catch {
      throw new DxfByteError("E_INPUT", start, "invalid DXF text encoding");
    }
  };

  const valueOf = (code: number, at: number): string => {
    const inRange = (lo: number, hi: number) => lo <= code && code <= hi;
    if (inRange(10, 59) || inRange(110, 149) || inRange(210, 239) || inRange(460, 469) || inRange(1010, 1059)) {
      const start = take(8);
      const value = view.getFloat64(start, true);
      if (!Number.isFinite(value)) throw new DxfByteError("E_INPUT", start, "non-finite DXF number");
      return String(value);
    }
    if (inRange(60, 79) || inRange(170, 179) || inRange(270, 289) || inRange(370, 389) || inRange(400, 409) || inRange(1060, 1070)) {
      return String(view.getInt16(take(2), true));
    }
    if (inRange(90, 99) || inRange(420, 429) || inRange(440, 459) || code === 1071) return String(view.getInt32(take(4), true));
    if (inRange(160, 169)) return String(view.getBigInt64(take(8), true));
    if (inRange(290, 299)) {
      const flag = view.getUint8(take(1));
      if (flag > 1) throw new DxfByteError("E_INPUT", offset - 1, "invalid DXF boolean");
      return String(flag);
    }
    if (inRange(310, 319) || code === 1004) {
      const start = take(view.getUint8(take(1)));
      let hex = "";
      for (let i = start; i < offset; i++) hex += bytes[i].toString(16).padStart(2, "0");
      return hex.toUpperCase();
    }
    if (code <= 9 || inRange(100, 102) || code === 105 || inRange(300, 309) || inRange(320, 369) ||
        inRange(390, 399) || inRange(410, 419) || inRange(430, 439) || inRange(470, 481) || inRange(999, 1009)) return text();
    throw new DxfByteError("E_INPUT", at, `unknown binary DXF group code ${code}`);
  };

  return () => {
    while (offset < bytes.length) {
      const line = offset;
      if (++groups > maxGroups) throw new DxfByteError("unregistered", line, `DXF group limit of ${maxGroups} exceeded`);
      let code = old ? view.getUint8(take(1)) : view.getUint16(take(2), true);
      if (old && code === 255) code = view.getUint16(take(2), true);
      const value = valueOf(code, line);
      if (code === 999) continue;
      if (versionNext && code === 1 && /^AC\d{4}$/.test(value)) {
        decoder = new TextDecoder(value < "AC1021" ? "windows-1252" : "utf-8", { fatal: true });
      }
      versionNext = code === 9 && value === "$ACADVER";
      return { code, value, line };
    }
    return undefined;
  };
}
