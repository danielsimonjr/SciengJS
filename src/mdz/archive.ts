/** Offline MDZ archive reader. Names are exact map keys and never filesystem paths. */
import { RenderError } from "../errors.ts";
import { LIMITS } from "../limits.ts";
import { readZipDirectory, readZipEntry, shown } from "../mesh/unzip.ts";
import { readManifest } from "./manifest.ts";

/** The maximum number of ZIP members, including explicit directory records. */
export const MDZ_MAX_ENTRIES = LIMITS.maxMdzEntries.default;
/** The maximum combined uncompressed size of the manifest, content and resources. */
export const MDZ_MAX_BYTES = LIMITS.maxMdzBytes.default;

/** An MDZ document with its original uncompressed files. */
export interface MdzDocument {
  /** The parsed manifest with the canonical version field. */
  manifest: Record<string, unknown>;
  /** UTF-8 text of the primary entry point without an initial byte order mark. */
  markdown: string;
  /** The exact archive path of the primary Markdown file. */
  entryPoint: string;
  /** Files in physical order, including manifest.json and the primary file. Stored files can alias the input. */
  files: Map<string, Uint8Array>;
  /** Recoverable deviations and features the reader could not verify. */
  warnings: string[];
}

/** Check a file path against MDZ §2.3 without folding case or normalizing Unicode. */
export function validateMdzPath(path: string): void {
  if (typeof path !== "string") throw new RenderError("E_INPUT", "MDZ paths must be strings");
  if (path.length > 510 || [...path].length > 255 || /[\u0000-\u001f\u007f-\u009f\ud800-\udfff\\<>:"|?*]/u.test(path)
    || path.split("/").some(part => !part || part.endsWith(" ") || part.endsWith("."))) {
    throw new RenderError("E_INPUT", `invalid MDZ path ${shown(path)}`);
  }
}

/** Check a set of ZIP names for duplicate paths and explicit or implied directory collisions. */
export function validateMdzPaths(names: Iterable<string>): void {
  const seen = new Set<string>();
  for (const name of names) {
    if (typeof name !== "string") throw new RenderError("E_INPUT", "MDZ paths must be strings");
    const path = name.endsWith("/") ? name.slice(0, -1) : name;
    validateMdzPath(path);
    if (seen.has(name)) throw new RenderError("E_INPUT", `duplicate MDZ entry ${shown(name)}`);
    seen.add(name);
  }
  for (const name of seen) {
    for (let i = name.indexOf("/"); i >= 0; i = name.indexOf("/", i + 1)) {
      if (seen.has(name.slice(0, i))) throw new RenderError("E_INPUT", `MDZ file conflicts with directory in ${shown(name)}`);
    }
  }
}

/** Read a stored or deflated MDZ document entirely in memory. maxBytes can lower the expansion limit. */
export function readMdz(bytes: Uint8Array, maxBytes = MDZ_MAX_BYTES): MdzDocument {
  if (!(bytes instanceof Uint8Array)) throw new RenderError("E_INPUT", "MDZ input must be bytes");
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new RenderError("E_CONFIG", "MDZ maxBytes must be a positive safe integer");
  const directory = readZipDirectory(bytes, {
    maxEntries: MDZ_MAX_ENTRIES, maxNameBytes: LIMITS.maxMdzNameBytes.default, maxTotalBytes: Math.min(maxBytes, MDZ_MAX_BYTES),
    ids: { entries: "maxMdzEntries", nameBytes: "maxMdzNameBytes", totalBytes: "maxMdzBytes" },
    localOrder: true, regularFilesOnly: true,
  });
  validateMdzPaths(directory.entries.keys());
  if (!directory.entries.has("manifest.json")) throw new RenderError("E_INPUT", "MDZ requires a root manifest.json");
  const files = new Map<string, Uint8Array>();
  for (const name of directory.entries.keys()) {
    const data = readZipEntry(bytes, directory, name, maxBytes);
    if (!name.endsWith("/")) files.set(name, data);
    else if (data.length) throw new RenderError("E_INPUT", `MDZ directory ${shown(name)} contains data`);
  }
  return readManifest(files, directory.entries.keys().next().value === "manifest.json");
}
