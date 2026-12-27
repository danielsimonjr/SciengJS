import { isUtf8 } from "node:buffer";
import { isDeepStrictEqual } from "node:util";
import { limitError, RenderError } from "../errors.ts";
import { LIMITS } from "../limits.ts";
import { convertModelFile, readModelFile, type ModelFileFormat, type ModelFileOutput } from "../model/index.ts";
import { readOutline } from "../outline/rows.ts";
import { BINARY_INPUT_TYPES, INPUT_TYPES, OUTPUT_FORMATS, type InputType, type OutputFormat } from "../types.ts";

/** A file format that a model can carry as a single source. */
export type SourceFormat = InputType | Exclude<OutputFormat, "model" | "scng">;

const types = new Set<string>([...INPUT_TYPES, ...OUTPUT_FORMATS]);
const binary = new Set<string>([...BINARY_INPUT_TYPES, "png", "jpeg", "webp", "pdf", "pdf3d", "u3d", "prc"]);
const title = "SciengJS source v1";
const suffix = "+base64";
const maxBytes = LIMITS.maxSourceBytes.default;
// A full part takes 4 MiB of ASCII, within the model string limit. Only the last part can need padding.
const partBytes = 3 * 2 ** 20;

function checkType(type: string): asserts type is SourceFormat {
  if (!types.has(type) || type === "model" || type === "scng") {
    throw new RenderError("E_UNSUPPORTED", "unknown or nested source format");
  }
}

function checkSize(bytes: number): void {
  if (bytes > maxBytes) throw limitError("maxSourceBytes", "source file exceeds the byte limit");
}

function checkSource(type: SourceFormat, source: string | Uint8Array): void {
  if (typeof source === "string") {
    if (binary.has(type)) throw new RenderError("E_INPUT", type + " requires bytes");
    checkSize(Buffer.byteLength(source) + title.length + type.length);
    if (/[\ud800-\udfff]/u.test(source)) throw new RenderError("E_INPUT", "invalid Unicode in source");
  } else {
    if (!(source instanceof Uint8Array)) throw new RenderError("E_INPUT", "expected source text or bytes");
    // The model reader charges every string property against one budget, including each language.
    const count = Math.max(1, Math.ceil(source.byteLength / partBytes));
    checkSize(4 * Math.ceil(source.byteLength / 3) + title.length + count * (type.length + suffix.length));
    if (type !== "dxf" && !binary.has(type) && !isUtf8(source)) throw new RenderError("E_INPUT", "invalid UTF-8 in source");
  }
}

function code(language: string, text: string) {
  return { type: "doc:code", props: { language, text } };
}

function document(name: string, children: ReturnType<typeof code>[]) {
  const version = { version: "0.1", minVersion: "0.1" };
  return {
    scieng: version,
    vocabularies: { doc: { ...version, id: "doc", required: true } },
    root: { type: "doc:document", props: { title: name }, children },
  };
}

function sourceDocument(type: SourceFormat, source: string | Uint8Array) {
  if (typeof source === "string") return document(title, [code(type, source)]);
  const children = [];
  // Keep one part for an empty file. Its language still distinguishes bytes from text.
  let start = 0;
  do {
    const part = source.subarray(start, start + partBytes);
    children.push(code(type + suffix, Buffer.from(part).toString("base64")));
    start += partBytes;
  } while (start < source.length);
  return document(title, children);
}

/** Save the supplied file without interpreting its contents. Bytes retain their encoding and byte order mark. */
export function packSourceFile(type: SourceFormat, source: string | Uint8Array, format: ModelFileFormat = "scng"): ModelFileOutput {
  checkType(type);
  checkSource(type, source);
  return convertModelFile("source.scng.json", JSON.stringify(sourceDocument(type, source)), format);
}

function invalid(): never {
  throw new RenderError("E_INPUT", "invalid source document or extra model data");
}

function decode(parts: string[]): Uint8Array {
  let total = 0;
  const buffers = parts.map(part => {
    const bytes = Buffer.from(part, "base64");
    total += bytes.length;
    checkSize(total);
    return bytes;
  });
  return new Uint8Array(Buffer.concat(buffers, total));
}

/** Extract one complete source from a checked model, including the two earlier outline documents. */
export function unpackSourceFile(path: string, source: string | Uint8Array): {
  type: SourceFormat; source: string | Uint8Array; warnings: string[];
} {
  if (typeof path !== "string" || (typeof source !== "string" && !(source instanceof Uint8Array))) {
    throw new RenderError("E_INPUT", "expected a model file name and text or bytes");
  }
  const { model, binaryBytes, warnings } = readModelFile(path, source);
  const name = model.root.props?.title;
  if (binaryBytes || (name !== title && name !== "Lean 4 module" && name !== "YAML document")) {
    throw new RenderError("E_UNSUPPORTED", "expected a single source document");
  }
  const children = model.root.children;
  const language = children?.[0]?.props?.language;
  if (!children || typeof language !== "string") invalid();
  const encoded = language.endsWith(suffix);
  const type = encoded ? language.slice(0, -suffix.length) : language;
  checkType(type);
  const outline = name !== title;
  if (children.length > (outline ? 2 : encoded ? Math.ceil(maxBytes / partBytes) : 1)) invalid();
  const parts = children.map(child => {
    const text = child.props?.text;
    return typeof text === "string" ? text : invalid();
  });
  const value = encoded ? decode(parts) : parts[0];
  checkSource(type, value);

  // Rebuild the complete tree to check the base64 alphabet, padding, part boundaries and all metadata.
  // For an earlier outline, the second block must be the exact view produced from this source.
  let expected: ReturnType<typeof document>;
  if (outline) {
    if (typeof value !== "string" || (type !== "lean" && type !== "yaml")) invalid();
    expected = document(type === "lean" ? "Lean 4 module" : "YAML document", [
      code(type, value), code("json", JSON.stringify(readOutline(type, value))),
    ]);
  } else {
    expected = sourceDocument(type, value);
  }
  if (!isDeepStrictEqual(model, expected)) invalid();
  return { type, source: value, warnings };
}
