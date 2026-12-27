import { RenderError } from "../errors.ts";
import { writeModelJson } from "./json.ts";
import { packInlineModel, readModel, readModelContainer, type Model } from "./reader.ts";

/** File names and media types of the two representations of a Scieng Universal Model. */
export const MODEL_FILE_FORMATS = Object.freeze({
  scng: Object.freeze({ extension: ".scng", mime: "application/vnd.scieng.model", binary: true } as const),
  model: Object.freeze({ extension: ".scng.json", mime: "application/vnd.scieng.model+json", binary: false } as const),
});

/** A model file format, independent of the render pair table. */
export type ModelFileFormat = keyof typeof MODEL_FILE_FORMATS;

/** A validated model with decoded chunks keyed by the reference objects in the model. */
export interface ModelFile {
  format: ModelFileFormat;
  model: Model;
  binaryBytes: number;
  chunks: ReadonlyMap<object, Uint8Array>;
  warnings: string[];
}

/** Bytes ready for the caller to save under the corresponding extension. */
export interface ModelFileOutput {
  format: ModelFileFormat;
  mime: string;
  bytes: Uint8Array;
  warnings: string[];
}

function descriptor(format: ModelFileFormat) {
  if (format !== "model" && format !== "scng") throw new RenderError("E_UNSUPPORTED", "unknown model file format");
  return MODEL_FILE_FORMATS[format];
}

function basename(path: string) {
  return path.slice(Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);
}

/** Match the whole suffix on a Windows or POSIX file name. Plain JSON has no model format. */
export function modelFormatFromPath(path: string): ModelFileFormat | undefined {
  const name = basename(path).toLowerCase();
  for (const format of ["model", "scng"] as const) {
    const { extension } = MODEL_FILE_FORMATS[format];
    if (name.length > extension.length && name.endsWith(extension)) return format;
  }
  return undefined;
}

/** Add a lower-case suffix, replacing a recognized model suffix in full. */
export function modelFileName(path: string, format: ModelFileFormat = "scng"): string {
  if (!basename(path)) throw new RenderError("E_INPUT", "expected a file name");
  const current = modelFormatFromPath(path);
  const stem = current ? path.slice(0, -MODEL_FILE_FORMATS[current].extension.length) : path;
  return stem + descriptor(format).extension;
}

/** Validate supplied data using the file name. No file system or network access occurs. */
export function readModelFile(path: string, source: string | Uint8Array): ModelFile {
  const format = modelFormatFromPath(path);
  if (!format) throw new RenderError("E_UNSUPPORTED", "expected a .scng or .scng.json file");
  if (format === "scng") {
    if (!(source instanceof Uint8Array)) throw new RenderError("E_INPUT", ".scng requires binary input");
    const { model, warnings, chunks, binaryBytes } = readModelContainer(source);
    return { format, model, warnings, chunks, binaryBytes };
  }
  const { model, warnings } = readModel(source);
  return { format, model, warnings, chunks: new Map(), binaryBytes: 0 };
}

/** Convert a checked file or make a byte-exact copy. Never discard a binary payload. */
export function convertModelFile(path: string, source: string | Uint8Array, format: ModelFileFormat = "scng"): ModelFileOutput {
  const { mime } = descriptor(format);
  const input = readModelFile(path, source);
  let bytes: Uint8Array;
  if (input.format === format) {
    bytes = typeof source === "string" ? new TextEncoder().encode(source) : new Uint8Array(source);
  } else if (format === "scng") {
    bytes = packInlineModel(input.model);
  } else {
    // Unknown optional vocabularies can have deferred data outside the decoded chunk map.
    if (input.binaryBytes !== 0) {
      throw new RenderError("E_UNSUPPORTED", "binary model data cannot be saved as .scng.json");
    }
    const text = writeModelJson(input.model);
    readModel(text);
    bytes = new TextEncoder().encode(text);
  }
  return { format, bytes, mime, warnings: input.warnings };
}
