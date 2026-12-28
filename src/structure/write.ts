import { Buffer } from "node:buffer";
import { RenderError } from "../errors.ts";
import { FORBIDDEN_CHAR_WARNING, xmlSafe } from "../svg/safe.ts";
import type { Structure } from "./types.ts";

/** The JSON text of a structure as bytes, and the warning of the forbidden-character rule when it changed a string. */
export interface StructureOutput {
  bytes: Uint8Array;
  warnings: string[];
}

/** What one walk of a value found. */
interface SafeWalk {
  /** True when the forbidden-character rule changed a string or a key. */
  changed: boolean;
}

/**
 * Copies a value for the JSON text. Each string and each key goes through the forbidden-character rule. A number that
 * is not finite rejects with E_INPUT, because JSON has no text for it. A key with the value undefined is absent.
 */
function safeCopy(value: unknown, path: string, walk: SafeWalk): unknown {
  if (typeof value === "string") {
    const safe = xmlSafe(value);
    if (safe !== value) walk.changed = true;
    return safe;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new RenderError("E_INPUT", `the json output holds a number that is not finite at ${path}`);
    return value;
  }
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.map((item, index) => safeCopy(item, `${path}[${index}]`, walk));
  if (typeof value === "object" && value !== null) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined) continue;
      // Object.defineProperty writes the key `__proto__` as an own key. A plain assignment sets the prototype.
      Object.defineProperty(out, safeCopy(key, path, walk) as string, { value: safeCopy(item, `${path}.${key}`, walk), enumerable: true, writable: true, configurable: true });
    }
    return out;
  }
  throw new RenderError("E_INTERNAL", `the json output holds a value of the kind ${value === null ? "null" : typeof value} at ${path}`);
}

/**
 * Writes one structure as JSON text: an indent of two spaces and a line feed at the end. Each string and each key
 * goes through the forbidden-character rule except YAML and MDZ data, whose keys must remain distinct. A number that is not
 * finite rejects with E_INPUT. A text over maxMemoryMb, in UTF-8 bytes, rejects with E_LIMIT.
 */
export function writeStructure(structure: Structure, maxMemoryMb: number): StructureOutput {
  const walk: SafeWalk = { changed: false };
  // The YAML and MDZ readers already check every scalar. Keep null and escaped controls in this JSON tree.
  const data = structure.schema === "yaml" || structure.schema === "mdz" ? structure : safeCopy(structure, "$", walk);
  // A compact manifest prevents indentation from expanding a deeply nested archive.
  const text = JSON.stringify(data, null, structure.schema === "mdz" ? 0 : 2) + "\n";
  const limitBytes = Math.floor(maxMemoryMb * 1048576);
  const size = Buffer.byteLength(text, "utf8");
  if (size > limitBytes) {
    throw new RenderError("E_LIMIT", `the json output needs ${size} bytes; the limit of maxMemoryMb is ${limitBytes} bytes`, { limit: "maxMemoryMb" });
  }
  return { bytes: new TextEncoder().encode(text), warnings: walk.changed ? [FORBIDDEN_CHAR_WARNING] : [] };
}

/**
 * Joins the warnings of a reader and of the writer. The writer has one warning, of the forbidden-character rule. It is
 * not added when a warning of the reader holds the same text already, with or without a line.
 */
export function joinWarnings(reader: readonly string[], writer: readonly string[]): string[] {
  return [...reader, ...writer.filter((warning) => !reader.some((given) => given.includes(warning)))];
}
