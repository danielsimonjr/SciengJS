import { isRenderError, limitError } from "../errors.ts";
import { webpSize } from "../interchange/media-webp.ts";
import { checkImage, MAX_IMAGE_BYTES } from "../ipynb/image.ts";
import { LIMITS } from "../limits.ts";
import type { OfflineMedia } from "../markdown/inline.ts";
import { sanitizeSvg } from "../svg/safe.ts";
import type { MdzDocument } from "./archive.ts";

interface ImageInfo {
  mime_type?: string;
  alt_text?: string;
}

interface ImageData {
  src: string;
  bytes: number;
}

function declaredImages(manifest: MdzDocument["manifest"]): Map<string, ImageInfo> {
  const result = new Map<string, ImageInfo>();
  const assets = manifest.assets;
  if (assets && typeof assets === "object" && "images" in assets && Array.isArray(assets.images)) {
    for (const image of assets.images) {
      if (typeof image?.path === "string") result.set(image.path, image);
    }
  }
  return result;
}

/** Manifest paths start at the archive root. Resolve other relative paths from the entry point, within that same root. */
function imagePath(doc: MdzDocument, url: string): string | undefined {
  // Even 255 four-byte scalars need only 3060 characters when percent-encoded.
  if (url.length > 4096) return undefined;
  let path: string;
  try {
    path = decodeURIComponent(url.split("#", 1)[0]);
  } catch {
    return undefined;
  }
  if (!path || path.startsWith("/") || /[:\\?\x00-\x1f\x7f-\x9f]/.test(path)) return undefined;
  if (doc.files.has(path)) return path;
  const parts = doc.entryPoint.split("/").slice(0, -1);
  for (const part of path.split("/")) {
    if (!part) return undefined;
    if (part === "..") {
      if (!parts.length) return undefined;
      parts.pop();
    } else if (part !== ".") {
      parts.push(part);
    }
  }
  return parts.join("/");
}

function mimeOf(path: string): string | undefined {
  if (/\.png$/i.test(path)) return "image/png";
  if (/\.jpe?g$/i.test(path)) return "image/jpeg";
  if (/\.webp$/i.test(path)) return "image/webp";
  if (/\.svg$/i.test(path)) return "image/svg+xml";
  return undefined;
}

/** Only checked raster data or sanitised SVG can become a data URL. */
function checkedImage(bytes: Uint8Array, mime: string | undefined, warn: (message: string) => void): ImageData | undefined {
  if (bytes.length > MAX_IMAGE_BYTES) throw limitError("maxEmbeddedImageBytes", `an MDZ image exceeds ${MAX_IMAGE_BYTES} bytes`);
  try {
    if (mime === "image/svg+xml") {
      const clean = sanitizeSvg(new TextDecoder().decode(bytes), { allowLinks: false });
      for (const warning of clean.warnings) warn(warning);
      bytes = Buffer.from(clean.svg);
    } else if (mime === "image/webp") {
      webpSize(bytes);
    } else if (mime !== "image/png" && mime !== "image/jpeg") {
      return undefined;
    }
    const base64 = Buffer.from(bytes).toString("base64");
    if (mime === "image/png" || mime === "image/jpeg") checkImage(mime, base64);
    return { src: `data:${mime};base64,${base64}`, bytes: bytes.length };
  } catch (error) {
    if (isRenderError(error) && (error.code === "E_INPUT" || error.code === "E_UNSUPPORTED")) return undefined;
    throw error;
  }
}

/** Cache both successful and failed checks. Count every displayed copy before the page can expand repeated images. */
export function archiveImages(doc: MdzDocument): OfflineMedia {
  const declarations = declaredImages(doc.manifest);
  const cache = new Map<string, ImageData | undefined>();
  let count = 0;
  let total = 0;
  return {
    image(url, alt, warn) {
      const path = imagePath(doc, url);
      if (!path) return undefined;
      const bytes = doc.files.get(path);
      if (!bytes) return undefined;
      const info = declarations.get(path);
      if (!cache.has(path)) cache.set(path, checkedImage(bytes, info?.mime_type ?? mimeOf(path), warn));
      const data = cache.get(path);
      if (!data) return undefined;
      const text = alt || (typeof info?.alt_text === "string" ? info.alt_text : "");
      total += data.bytes + Buffer.byteLength(text);
      if (++count > LIMITS.maxEmbeddedImages.default) throw limitError("maxEmbeddedImages", "too many images in the MDZ page");
      if (total > LIMITS.maxTotalImageBytes.default) throw limitError("maxTotalImageBytes", "the images of the MDZ page exceed the total byte limit");
      return { kind: "image", src: data.src, text };
    },
  };
}
