// Independent checks for the stored ZIP archives that the 3MF and USDZ writers produce.
import { expect } from "bun:test";
import { zipCrc } from "./zip-files.ts";

/** Read the central directory and check each local header and its uncompressed data. */
export function entriesOf(bytes: Uint8Array): { name: string; local: number; data: number; extra: number; size: number; crc: number }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = bytes.byteLength - 22;
  expect(view.getUint32(eocd, true)).toBe(0x06054b50);
  const directory = view.getUint32(eocd + 16, true);
  expect(view.getUint32(eocd + 12, true)).toBe(eocd - directory);
  let central = directory;
  const out = [];
  for (let n = 0; n < view.getUint16(eocd + 10, true); n++) {
    expect(view.getUint32(central, true)).toBe(0x02014b50);
    const nameLength = view.getUint16(central + 28, true);
    const local = view.getUint32(central + 42, true);
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    expect(view.getUint16(local + 26, true)).toBe(nameLength);
    const name = bytes.subarray(central + 46, central + 46 + nameLength);
    expect(bytes.subarray(local + 30, local + 30 + nameLength)).toEqual(name);
    const extra = view.getUint16(local + 28, true);
    const data = local + 30 + nameLength + extra;
    const size = view.getUint32(central + 20, true);
    expect(data + size).toBeLessThanOrEqual(directory);
    expect(view.getUint16(central + 10, true)).toBe(0);
    expect(view.getUint16(local + 8, true)).toBe(0);
    expect(view.getUint32(central + 24, true)).toBe(size);
    expect(view.getUint32(local + 18, true)).toBe(size);
    expect(view.getUint32(local + 22, true)).toBe(size);
    const crc = view.getUint32(central + 16, true);
    expect(view.getUint32(local + 14, true)).toBe(crc);
    expect(zipCrc(bytes.subarray(data, data + size))).toBe(crc);
    out.push({ name: new TextDecoder().decode(name), local, data, extra, size, crc });
    central += 46 + nameLength + view.getUint16(central + 30, true) + view.getUint16(central + 32, true);
  }
  expect(central).toBe(eocd);
  return out;
}

/** Return the data of each file in a stored ZIP archive, by name. */
export function storedZipFiles(bytes: Uint8Array): Record<string, Uint8Array> {
  return Object.fromEntries(entriesOf(bytes).map(({ name, data, size }) => [name, bytes.subarray(data, data + size)]));
}
