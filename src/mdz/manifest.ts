/** MDZ core manifest and file references. Optional viewer metadata is preserved as data. */
import { createHash } from "node:crypto";
import { limitError, RenderError } from "../errors.ts";
import { LIMITS } from "../limits.ts";
import { shown } from "../mesh/unzip.ts";
import { parseModelJson, writeModelJson } from "../model/json.ts";
import type { MdzDocument } from "./archive.ts";

type Fields = Record<string, unknown>;
const input = (message: string) => new RenderError("E_INPUT", `MDZ ${message}`);
const integrity = (message: string) => new RenderError("E_INTEGRITY", `MDZ ${message}`);

function object(value: unknown, field: string): Fields {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw input(`${field} must be an object`);
  return value as Fields;
}

function string(value: unknown, field: string): string {
  if (typeof value !== "string" || !value) throw input(`${field} must be a nonempty string`);
  return value;
}

function list(value: unknown, field: string): unknown[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw input(`${field} must be an array`);
  return value;
}

function entries(value: unknown, field: string): Fields[] {
  return list(value, field).map(item => object(item, field));
}

function decode(data: Uint8Array, path: string): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    throw input(`${shown(path)} must contain UTF-8 text`);
  }
}

function checkDepth(value: unknown, level: number): void {
  if (value === null || typeof value !== "object") return;
  if (level > LIMITS.maxNesting.default) throw limitError("maxNesting", "MDZ manifest nesting is too deep");
  for (const child of Object.values(value)) checkDepth(child, level + 1);
}

function parseManifest(source: Uint8Array): Fields {
  // The shared JSON reader checks duplicate keys, numbers and text before JSON.parse.
  try {
    const root = object(parseModelJson(decode(source, "manifest.json"), { maxJsonValues: LIMITS.maxMdzValues.default }), "manifest");
    checkDepth(root, 1);
    return root;
  } catch (error) {
    if (error instanceof RenderError && error.limit === "maxJsonValues") throw limitError("maxMdzValues", "too many MDZ manifest values");
    throw error;
  }
}

function checkDate(value: unknown, field: string): void {
  const match = /^(\d{4})-(0[1-9]|1[0-2])-(\d\d)T(?:[01]\d|2[0-3]):[0-5]\d:(?:[0-5]\d|60)(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i.exec(string(value, field));
  if (match) {
    const year = Number(match[1]);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (Number(match[3]) >= 1 && Number(match[3]) <= days[Number(match[2]) - 1]) return;
  }
  throw input(`${field} must be an RFC 3339 timestamp with time zone`);
}

function versionOf(root: Fields): string {
  if ((root.mdz_version === undefined) === (root.mdx_version === undefined)) throw input("expected exactly one version field");
  const version = string(root.mdz_version === undefined ? root.mdx_version : root.mdz_version, "version");
  if (!/^(?:2\.0|1\.1)\.(?:0|[1-9]\d*)$/.test(version)) throw new RenderError("E_UNSUPPORTED", `unsupported MDZ version ${shown(version)}`);
  return version;
}

function tag(value: unknown): string {
  const name = string(value, "locale tag");
  if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{1,8})*$/.test(name)) throw input("invalid locale tag");
  return name.toLowerCase();
}

function unique(seen: Set<string>, id: string): void {
  if (seen.has(id)) throw input(`duplicate identifier ${shown(id)}`);
  seen.add(id);
}

function checkOrder(files: Map<string, Uint8Array>, primary: string, points: Set<string>): boolean {
  let group = 0;
  let previousStyle = "";
  let size = 0;
  for (const [path, bytes] of files) {
    let next: number;
    if (path === primary) next = 1;
    else if (points.has(path)) next = 2;
    else if (path.startsWith("styles/")) {
      // UTF-8 byte order follows Unicode scalar order, including non-BMP path components.
      if (Buffer.compare(Buffer.from(previousStyle), Buffer.from(path)) > 0) return false;
      previousStyle = path;
      next = 3;
    } else if (path === "annotations/annotations.json") next = 4;
    else if (path.startsWith("assets/data/") || path.startsWith("assets/fonts/")) next = 5;
    else if (path.startsWith("assets/")) {
      if (bytes.length < size) return false;
      size = bytes.length;
      next = 6;
    } else continue;
    if (next < group) return false;
    group = next;
  }
  return true;
}

/** Validate the static subset against the original files, preserving spellings until after integrity checks. */
export function readManifest(files: Map<string, Uint8Array>, manifestFirst: boolean): MdzDocument {
  const source = files.get("manifest.json");
  if (!source) throw input("requires manifest.json");
  const root = parseManifest(source);
  const version = versionOf(root);
  const v2 = version.startsWith("2.");
  const document = object(root.document, "document");
  const id = string(document.id, "document.id");
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) || (v2 && id !== id.toLowerCase())) throw input("invalid document UUID");
  string(document.title, "document.title");
  checkDate(document.created, "document.created");
  checkDate(document.modified, "document.modified");
  const content = object(root.content, "content");
  if (content.encoding !== undefined && !/^utf-?8$/i.test(string(content.encoding, "content.encoding"))) {
    throw new RenderError("E_UNSUPPORTED", "MDZ requires UTF-8 content");
  }
  const warnings = new Set<string>();
  const file = (path: unknown): Uint8Array => {
    const name = string(path, "path");
    const bytes = files.get(name);
    if (!bytes || name === "manifest.json") throw input(`missing or invalid file ${shown(name)}`);
    return bytes;
  };

  // One large file may be referenced repeatedly, including across locales and variants.
  const hashes = new Map<Uint8Array, Map<string, string>>();
  function verify(bytes: Uint8Array, expected: unknown, field: string): void {
    if (expected === undefined) return;
    const hash = string(expected, field);
    if (!/^(?:(?:sha256|blake3):[0-9a-f]{64}|sha512:[0-9a-f]{128})$/.test(hash)) throw input(`invalid ${field} digest`);
    const [algorithm, hex] = hash.split(":");
    if (algorithm === "blake3") {
      warnings.add("BLAKE3 digests are not verified");
      return;
    }
    const known = hashes.get(bytes) ?? new Map<string, string>();
    if (!known.has(algorithm)) known.set(algorithm, createHash(algorithm).update(bytes).digest("hex"));
    hashes.set(bytes, known);
    if (known.get(algorithm) !== hex) throw integrity(`${field} mismatch`);
  }

  const entryPoint = string(content.entry_point, "content.entry_point");
  const primary = file(entryPoint);
  verify(primary, document.content_id, "document.content_id");
  const markdown = decode(primary, entryPoint);
  const points = new Set([entryPoint]);
  function alternate(value: unknown): void {
    const path = string(value, "entry_point");
    if (!points.has(path)) decode(file(path), path);
    points.add(path);
  }
  if (document.cover_image !== undefined) file(document.cover_image);
  if (content.locales !== undefined) {
    const locales = object(content.locales, "content.locales");
    const tags = new Set<string>();
    for (const item of entries(locales.available, "available")) {
      unique(tags, tag(item.tag));
      alternate(item.entry_point);
      if (item.cover_image !== undefined) file(item.cover_image);
    }
    if (!tags.has(tag(locales.default))) throw input("missing default locale");
    for (const name of list(locales.fallback, "fallback")) tag(name);
  }
  const variants = new Set<string>();
  for (const item of entries(content.variants, "content.variants")) {
    unique(variants, string(item.id, "variant id"));
    alternate(item.entry_point);
  }
  for (const item of entries(content.additional_files, "additional_files")) file(item.path);
  const includes = new Set<string>();
  for (const item of entries(content.includes, "content.includes")) {
    unique(includes, string(item.id, "include id"));
    const target = string(item.target, "include target");
    if (/^(?:mdz|https):\/\//i.test(target)) {
      warnings.add("External includes are disabled and their digests are not verified");
    } else verify(file(target.split("#", 1)[0]), item.content_hash, "include content_hash");
  }

  function asset(item: Fields): void {
    const bytes = file(item.path);
    if (item.size_bytes !== undefined) {
      if (typeof item.size_bytes !== "number" || !Number.isSafeInteger(item.size_bytes) || item.size_bytes < 0) throw input("invalid size_bytes");
      if (item.size_bytes !== bytes.length) throw integrity("asset size_bytes mismatch");
    }
    if (item.checksum !== undefined) {
      if (item.content_hash !== undefined && item.content_hash !== item.checksum) throw input("asset checksum conflicts with content_hash");
      if (v2 && item.content_hash === undefined) warnings.add("MDZ 2.0 asset uses deprecated checksum");
    }
    verify(bytes, item.content_hash === undefined ? item.checksum : item.content_hash, "asset content_hash");
  }

  if (root.assets !== undefined) {
    for (const [category, group] of Object.entries(object(root.assets, "assets"))) {
      if (!["images", "video", "audio", "models", "documents", "data", "fonts", "other"].includes(category)) throw input("unknown asset category");
      for (const item of entries(group, "assets")) {
        asset(item);
        for (const variant of entries(item.variants, "asset variants")) asset(variant);
        const tags = new Set<string>();
        for (const locale of entries(item.locales, "asset locales")) {
          unique(tags, tag(locale.tag));
          file(locale.path);
        }
        for (const caption of entries(item.captions, "captions")) file(caption.path);
        for (const key of ["poster", "transcript", "preview"]) if (item[key] !== undefined) file(item[key]);
        for (const key of ["textures", "binary_buffers"]) for (const path of list(item[key], key)) file(path);
        if (item.accessibility !== undefined) {
          const access = object(item.accessibility, "accessibility");
          for (const key of ["long_description_path", "audio_description_track", "sign_language_track",
            "extended_descriptions", "transcript", "sonification", "tactile_alternative"]) if (access[key] !== undefined) file(access[key]);
        }
      }
    }
  }
  for (const [path, bytes] of files) {
    if (!path.startsWith("assets/by-hash/")) continue;
    const match = /^assets\/by-hash\/([^/]+)\/([^./]+)(?:\.[^/]+)?$/.exec(path);
    if (!match) throw input("invalid content-addressed path");
    verify(bytes, match[1] + ":" + match[2], "content-addressed file");
  }
  if (root.interactivity !== undefined) {
    const interactive = object(root.interactivity, "interactivity");
    for (const script of entries(interactive.scripts, "scripts")) file(script.path);
    for (const kernel of entries(interactive.kernels, "kernels")) if (kernel.spec_path !== undefined) file(kernel.spec_path);
  }
  if (root.security !== undefined) {
    const security = object(root.security, "security");
    if (security.signature !== undefined && security.signatures !== undefined) throw input("conflicting signature fields");
    if (security.signature !== undefined || security.signatures !== undefined) warnings.add("MDZ signatures are not verified");
    if (security.integrity !== undefined) {
      const settings = object(security.integrity, "security.integrity");
      const { manifest_checksum, ...rest } = settings;
      if (manifest_checksum !== undefined) {
        const hash = string(manifest_checksum, "manifest_checksum");
        if (settings.algorithm !== undefined && settings.algorithm !== hash.split(":", 1)[0]) throw input("manifest checksum algorithm mismatch");
        // §9.6 JCS covers the original version field, signatures and even an empty integrity object.
        const canonical = writeModelJson({ ...root, security: { ...security, integrity: rest } });
        verify(Buffer.from(canonical), hash, "manifest_checksum");
      }
    }
  }
  if (v2 && (!manifestFirst || !checkOrder(files, entryPoint, points))) warnings.add("MDZ 2.0 members are out of order");
  if (root.mdx_version !== undefined) {
    root.mdz_version = version;
    delete root.mdx_version;
  }
  return { manifest: root, markdown, entryPoint, files, warnings: [...warnings] };
}
