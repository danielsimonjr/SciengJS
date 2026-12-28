import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { limitError, RenderError } from "../errors.ts";
import { LIMITS } from "../limits.ts";
import { writeStoredZip } from "../mesh/zip.ts";
import type { RenderAsset } from "../types.ts";
import { MDZ_MAX_BYTES, MDZ_MAX_ENTRIES, validateMdzPaths } from "./archive.ts";

/** Metadata and embedded resources for a new static document. */
export interface MdzOptions {
  /** Defaults to the first level-one heading or Untitled. */
  title?: string;
  /** Each name is an archive path under assets/. Use that path in the Markdown. */
  assets?: readonly RenderAsset[];
}

const encoder = new TextEncoder();
const created = "1980-01-01T00:00:00Z";
const categories = new Set(["images", "video", "audio", "models", "documents", "data", "fonts"]);

function digest(bytes: Uint8Array): string {
  return "sha256:" + createHash("sha256").update(bytes).digest("hex");
}

// UUIDv8 with the first 122 available bits of the SHA-256 of the ordered document description.
function documentId(description: string): string {
  const bytes = createHash("sha256").update(description).digest();
  bytes[6] = (bytes[6]! & 15) | 128;
  bytes[8] = (bytes[8]! & 63) | 128;
  const id = bytes.toString("hex", 0, 16);
  return [id.slice(0, 8), id.slice(8, 12), id.slice(12, 16), id.slice(16, 20), id.slice(20)].join("-");
}

function assetRank(asset: RenderAsset): number {
  return /^assets\/(?:data|fonts)\//.test(asset.name) ? -1 : asset.bytes.length;
}

function checkSize(size: number): void {
  if (size > MDZ_MAX_BYTES) throw limitError("maxMdzBytes", "the MDZ files exceed 32 MiB");
}

function orderedAssets(assets: readonly RenderAsset[], size: number): RenderAsset[] {
  if (!Array.isArray(assets)) throw new RenderError("E_INPUT", "MDZ assets must be an array");
  if (assets.length + 2 > MDZ_MAX_ENTRIES) throw limitError("maxMdzEntries", "an MDZ archive can contain at most 1024 files");
  for (const asset of assets) {
    if (typeof asset?.name !== "string" || !asset.name.startsWith("assets/") || asset.name.startsWith("assets/by-hash/") || asset.name.endsWith("/")) {
      throw new RenderError("E_INPUT", "an MDZ asset needs an ordinary file path under assets/");
    }
    if (!(asset.bytes instanceof Uint8Array) || typeof asset.mime !== "string" || asset.mime.length > 255 || !/^[\w!#$&^.+-]+\/[\w!#$&^.+-]+$/.test(asset.mime)) {
      throw new RenderError("E_INPUT", "an MDZ asset needs bytes and a media type");
    }
    size += asset.bytes.length;
    checkSize(size);
  }
  validateMdzPaths(assets.map((asset) => asset.name));
  return [...assets].sort((a, b) => assetRank(a) - assetRank(b) || Buffer.compare(Buffer.from(a.name), Buffer.from(b.name)));
}

/** Write a reproducible MDZ 2.0 archive in memory. No path or URL in the Markdown is opened. */
export function writeMdz(markdown: string, options: MdzOptions = {}): Uint8Array {
  if (typeof markdown !== "string" || /[\ud800-\udfff]/u.test(markdown)) throw new RenderError("E_INPUT", "MDZ requires Unicode Markdown text");
  if (!options || typeof options !== "object" || Array.isArray(options)) throw new RenderError("E_INPUT", "MDZ options must be an object");
  checkSize(Buffer.byteLength(markdown));
  const title = options.title === undefined ? (/^#[ \t]+([^\r\n]+)/m.exec(markdown.replace(/^\ufeff/, ""))?.[1]?.trim() || "Untitled") : options.title;
  if (typeof title !== "string" || !title.trim() || /[\ud800-\udfff]/u.test(title)) throw new RenderError("E_INPUT", "MDZ requires a nonempty Unicode title");
  if (Buffer.byteLength(title) > LIMITS.maxStringBytes.default) throw limitError("maxStringBytes", "the MDZ title exceeds 10 MiB");
  const content = encoder.encode(markdown);
  const files = orderedAssets(options.assets === undefined ? [] : options.assets, content.length);
  const assets: Record<string, { path: string; mime_type: string; size_bytes: number; content_hash: string }[]> = {};
  let size = content.length;
  for (const { name, bytes, mime } of files) {
    const group = name.split("/")[1]!;
    const category = categories.has(group) ? group : "other";
    (assets[category] ??= []).push({ path: name, mime_type: mime, size_bytes: bytes.length, content_hash: digest(bytes) });
    size += bytes.length;
  }
  const contentId = digest(content);
  const id = documentId(JSON.stringify([title, contentId, assets]));
  const manifest = encoder.encode(JSON.stringify({
    mdz_version: "2.0.0",
    document: { id, title, created, modified: created, content_id: contentId },
    content: { entry_point: "document.md", encoding: "UTF-8", markdown_variant: "CommonMark" },
    assets,
    security: { permissions: {
      allow_external_links: false, allow_external_images: false, allow_external_includes: false,
      allow_scripts: false, allow_kernels: false,
    } },
  }, null, 2) + "\n");
  checkSize(size + manifest.length);
  return writeStoredZip([
    { name: "manifest.json", data: manifest },
    { name: "document.md", data: content },
    ...files.map(({ name, bytes }) => ({ name, data: bytes })),
  ]);
}
