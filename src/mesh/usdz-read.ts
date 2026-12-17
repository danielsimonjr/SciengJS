/**
 * The reader of a USD package (design section "USD input", part "USD packages"). A `usdz` file is a ZIP archive with
 * stored entries only. The ZIP reader of the mesh stage (`unzip.ts`) reads the archive with its rules and its limits,
 * and this module adds the rules of a package. The reader copies no entry data. It reads the first entry only, which
 * must be a USD text file. The reader extracts no file and opens no path.
 */
import { RenderError } from "../errors.ts";
import { DESCRIPTOR_FLAG, readZipDirectory, shown } from "./unzip.ts";
import { crc32 } from "./zip.ts";
import { readUsda, type UsdaResult } from "./usda-mesh.ts";

/** The first bytes of a binary USD file. */
const USDC_MAGIC = "PXR-USDC";

/** One entry of a package: its name, its data as a view of the package bytes, and the CRC-32 that the directory gives. */
export interface UsdzEntry {
  name: string;
  data: Uint8Array;
  crc: number;
}

/** The first USD text file of a package, with the number of the other entries. */
export interface UsdzLayer {
  name: string;
  text: string;
  others: number;
}

const input = (message: string): RenderError => new RenderError("E_INPUT", `the usdz file ${message}`);
const unsupported = (message: string): RenderError => new RenderError("E_UNSUPPORTED", `the usdz file ${message}`);

/** Whether the data starts with the given ASCII text. Data that is shorter than the text does not start with it. */
function startsWith(data: Uint8Array, text: string): boolean {
  for (let i = 0; i < text.length; i++) if (data[i] !== text.charCodeAt(i)) return false;
  return true;
}

/**
 * Reads the entries of a USD package, in the sequence of the directory. The ZIP reader checks the archive first, with
 * its rules and its limits. An entry name with a colon then rejects with E_INPUT, and a compressed entry and an entry
 * with a data descriptor reject with E_UNSUPPORTED, also an entry that the reader does not read. The data of an entry is a view of the bytes: the function copies no data.
 */
export function readUsdzEntries(bytes: Uint8Array): UsdzEntry[] {
  const directory = readZipDirectory(bytes);
  const entries: UsdzEntry[] = [];
  for (const { name, method, flags, crc, size, dataOffset } of directory.entries.values()) {
    const entry = `the entry ${shown(name)}`;
    if (name.includes(":")) throw input(`has the entry name ${shown(name)}; an entry name of a package has no colon`);
    if ((flags & DESCRIPTOR_FLAG) !== 0) throw unsupported(`has ${entry} with a data descriptor`);
    if (method !== 0) throw unsupported(`has ${entry} with the compression method ${method}; a USD package holds stored entries only`);
    entries.push({ name, data: bytes.subarray(dataOffset, dataOffset + size), crc });
  }
  return entries;
}

/**
 * Reads the first entry of a USD package as a USD text file. The first entry is the root layer of the package. A
 * first entry in the binary form `usdc` rejects with E_UNSUPPORTED. A first entry that is not a USD file, data that
 * does not agree with the CRC-32 of the directory, and text that is not valid UTF-8 reject with E_INPUT. The reader
 * removes one byte order mark from the text.
 */
export function readUsdzLayer(bytes: Uint8Array): UsdzLayer {
  const entries = readUsdzEntries(bytes);
  // The ZIP reader rejects an archive with no entry, so the first entry is there.
  const first = entries[0]!;
  const entry = `the first entry ${shown(first.name)}`;
  const lower = first.name.toLowerCase();
  const { data } = first;
  const binary = unsupported(`has ${entry}, which is a usdc file; the reader does not read the binary form of USD`);
  if (lower.endsWith(".usdc") || startsWith(data, USDC_MAGIC)) throw binary;
  if (!lower.endsWith(".usda") && !lower.endsWith(".usd")) throw input(`has ${entry}, which is not a USD file; the first entry must be a usda file`);
  const found = crc32(data);
  if (found !== first.crc) {
    throw input(`has ${entry} with the CRC-32 ${found.toString(16).padStart(8, "0")}, but the directory gives ${first.crc.toString(16).padStart(8, "0")}`);
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data);
  } catch {
    throw input(`has ${entry} with text that is not valid UTF-8`);
  }
  return { name: first.name, text: text.charCodeAt(0) === 0xfeff ? text.slice(1) : text, others: entries.length - 1 };
}

/**
 * Reads a USD package to meshes, as `readUsda` reads the text of its first entry. An error of the text has the line
 * and the column in that entry. A package with more entries gives a warning: the reader reads the first entry only.
 */
export function readUsdz(bytes: Uint8Array, maxFacets: number, maxTokens?: number): UsdaResult {
  const layer = readUsdzLayer(bytes);
  const { meshes, warnings } = readUsda(layer.text, maxFacets, maxTokens);
  if (layer.others > 0) {
    warnings.push(`the package holds ${layer.others === 1 ? "1 other entry" : `${layer.others} other entries`}; the reader reads the first entry only`);
  }
  return { meshes, warnings };
}
