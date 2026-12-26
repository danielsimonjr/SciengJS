import { RenderError } from "../errors.ts";

/** The default page width of a png, in CSS pixels. */
export const DEFAULT_WIDTH = 800;
/** The default page height of a png, in CSS pixels. */
export const DEFAULT_HEIGHT = 600;
/** The default device scale of a png. */
export const DEFAULT_SCALE = 1;
/** The largest width or height of a png, in CSS pixels. */
export const MAX_SIDE = 16384;
/** The largest device scale of a png. */
export const MAX_SCALE = 8;
/** The largest count of device pixels of a png: (width * scale) * (height * scale). */
export const MAX_DEVICE_PIXELS = 64 * 1024 * 1024;
/** The output formats that only a browser screenshot writes. */
export const IMAGE_FORMATS = ["webp", "jpeg"] as const;
/** One format of IMAGE_FORMATS. */
export type ImageFormat = (typeof IMAGE_FORMATS)[number];
/** A format that a browser screenshot writes: png, or one format of IMAGE_FORMATS. */
export type RasterFormat = "png" | ImageFormat;
/** The default of the option quality of a webp or a jpeg. */
export const DEFAULT_QUALITY = 90;
/** The longest side of a WebP image, in pixels. The format holds each side in 14 bits. */
export const MAX_WEBP_SIDE = 16383;
/** The longest side of a JPEG image, in pixels. The format holds each side in 16 bits. */
export const MAX_JPEG_SIDE = 65535;
/** The longest selector of the option selector, in characters. */
export const MAX_SELECTOR_CHARS = 512;
/** The largest count of refused URLs that get one warning each. */
export const MAX_BLOCKED_WARNINGS = 50;
/** The largest count of URL characters in one warning. */
export const MAX_WARNING_URL_CHARS = 200;

/** The options of html to png. */
export interface PngOptions {
  width: number;
  height: number;
  scale: number;
  /** A CSS selector. The png then shows the box of the first element that matches it, not the page. */
  selector?: string;
}

function rejectUnknownKeys(options: Record<string, unknown>, allowed: readonly string[], pair: string): void {
  for (const key of Object.keys(options)) {
    if (!allowed.includes(key)) {
      throw new RenderError("E_INPUT", `${pair} takes no option ${key}`);
    }
  }
}

function positiveInteger(options: Record<string, unknown>, key: string, fallback: number): number {
  if (!(key in options)) return fallback;
  const value = options[key];
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  throw new RenderError("E_INPUT", `option ${key} must be a whole number greater than 0`);
}

function positiveNumber(options: Record<string, unknown>, key: string, fallback: number): number {
  if (!(key in options)) return fallback;
  const value = options[key];
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  throw new RenderError("E_INPUT", `option ${key} must be a finite number greater than 0`);
}

/** Reads the option selector. It must be text of 1 to MAX_SELECTOR_CHARS characters, or be absent. */
function selectorOption(options: Record<string, unknown>): string | undefined {
  if (!("selector" in options)) return undefined;
  const value = options.selector;
  if (typeof value === "string" && value.length >= 1 && value.length <= MAX_SELECTOR_CHARS) return value;
  throw new RenderError("E_INPUT", `option selector must be text of 1 to ${MAX_SELECTOR_CHARS} characters`);
}

/**
 * Checks the options of html to png. An unknown key, a bad value, a side over MAX_SIDE, a scale over MAX_SCALE
 * or a device pixel count over MAX_DEVICE_PIXELS rejects with E_INPUT.
 */
export function parsePngOptions(options: Record<string, unknown>): PngOptions {
  rejectUnknownKeys(options, ["width", "height", "scale", "selector"], "html to png");
  const width = positiveInteger(options, "width", DEFAULT_WIDTH);
  const height = positiveInteger(options, "height", DEFAULT_HEIGHT);
  const scale = positiveNumber(options, "scale", DEFAULT_SCALE);
  const selector = selectorOption(options);
  if (width > MAX_SIDE || height > MAX_SIDE) {
    throw new RenderError("E_INPUT", `options width and height must not be more than ${MAX_SIDE}`);
  }
  if (scale > MAX_SCALE) {
    throw new RenderError("E_INPUT", `option scale must not be more than ${MAX_SCALE}`);
  }
  if (width * scale * (height * scale) > MAX_DEVICE_PIXELS) {
    throw new RenderError("E_INPUT", `the png must not have more than ${MAX_DEVICE_PIXELS} device pixels`);
  }
  if (Math.round(width * scale) < 1 || Math.round(height * scale) < 1) {
    throw new RenderError("E_INPUT", `option scale ${scale} gives a png of no pixel: width and height times scale must each be at least 1`);
  }
  return selector === undefined ? { width, height, scale } : { width, height, scale, selector };
}

/** Tells whether a format is webp or jpeg. */
export function isImageFormat(format: string): format is ImageFormat {
  return (IMAGE_FORMATS as readonly string[]).includes(format);
}

/** The screenshot format of a request format. A format that no screenshot writes rejects with E_INTERNAL. */
export function rasterFormatOf(format: string): RasterFormat {
  if (format === "png" || isImageFormat(format)) return format;
  throw new RenderError("E_INTERNAL", `the browser stage writes no screenshot in the format ${format}`);
}

/** Reads the option quality of a webp or a jpeg. An absent value gives DEFAULT_QUALITY. A value that is not a whole number from 1 to 100 rejects with E_INPUT. */
export function readQuality(options: Record<string, unknown>): number {
  const value: unknown = options.quality;
  if (value === undefined) return DEFAULT_QUALITY;
  if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 100) return value;
  throw new RenderError("E_INPUT", "option quality must be a whole number from 1 to 100");
}

/**
 * Checks the size of a screenshot in device pixels, before the capture. A side of less than 1 pixel, and a count of
 * pixels over MAX_DEVICE_PIXELS, reject with E_INPUT. RGBA pixels that need more than maxMemoryMb megabytes reject
 * with E_LIMIT. A side that the format cannot hold rejects with E_LIMIT: MAX_WEBP_SIDE for webp and MAX_JPEG_SIDE for jpeg.
 */
export function checkImageSize(format: RasterFormat, width: number, height: number, maxMemoryMb: number): void {
  if (width < 1 || height < 1) {
    throw new RenderError("E_INPUT", `option scale gives a ${format} of no pixel: the image would be ${width} by ${height} pixels`);
  }
  if (width * height > MAX_DEVICE_PIXELS) {
    throw new RenderError("E_INPUT", `the ${format} must not have more than ${MAX_DEVICE_PIXELS} device pixels; the image would be ${width} by ${height} pixels`);
  }
  const needed = width * height * 4;
  const limitBytes = maxMemoryMb * 1048576;
  if (needed > limitBytes) {
    throw new RenderError("E_LIMIT", `the ${format} needs ${needed} bytes of pixels; the limit is ${limitBytes} bytes`, { limit: "unregistered" });
  }
  const maxSide = format === "webp" ? MAX_WEBP_SIDE : format === "jpeg" ? MAX_JPEG_SIDE : Number.POSITIVE_INFINITY;
  if (width > maxSide || height > maxSide) {
    throw new RenderError("E_LIMIT", `the ${format} would be ${width} by ${height} pixels; a ${format} side must not be more than ${maxSide} pixels`, { limit: "unregistered" });
  }
}

/** The options of a screenshot of a page: the options of a png, and the quality of a webp or a jpeg. */
export interface ImageOptions extends PngOptions {
  /** The quality of a webp or a jpeg. A png has none. */
  quality?: number;
}

/**
 * Checks the options of a screenshot of a page in one format. A png takes the options of parsePngOptions. A webp or
 * a jpeg takes the same options and quality. The size of the page in device pixels goes through checkImageSize. With a
 * selector, the image shows one element and not the page, so the capture checks the size of that element.
 */
export function parseImageOptions(options: Record<string, unknown>, format: RasterFormat, maxMemoryMb: number): ImageOptions {
  if (format === "png") return parsePngOptions(options);
  const { quality: _quality, ...rest } = options;
  const quality = readQuality(options);
  const page = parsePngOptions(rest);
  if (page.selector === undefined) {
    checkImageSize(format, Math.round(page.width * page.scale), Math.round(page.height * page.scale), maxMemoryMb);
  }
  return { ...page, quality };
}

/** Checks the options of html to pdf. The pdf takes no option. */
export function parsePdfOptions(options: Record<string, unknown>): void {
  rejectUnknownKeys(options, [], "html to pdf");
}

/** The HTML text of a source. A source that is bytes rejects with E_INPUT. */
export function htmlSource(source: string | Uint8Array): string {
  if (typeof source !== "string") {
    throw new RenderError("E_INPUT", "html takes text, not bytes");
  }
  return source;
}

/** The browser path of the settings. A missing path rejects with E_STAGE_MISSING. */
export function browserPathOf(browser: string | undefined): string {
  if (browser === undefined || browser === "") {
    throw new RenderError("E_STAGE_MISSING", "the browser stage needs SCIENG_BROWSER or the browser configuration key");
  }
  return browser;
}

/** Writes each control character, and U+2028 and U+2029, as a \uXXXX escape. */
function escapeControls(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

/**
 * One warning for each request that the page made and the client refused, up to MAX_BLOCKED_WARNINGS. A URL is cut
 * to MAX_WARNING_URL_CHARS and its control characters are escaped. One last warning counts the requests over the cap.
 * `total` is the number of refused requests, which is more than the URLs of a record that reached its own cap.
 */
export function blockedWarnings(blocked: readonly string[], total: number = blocked.length): string[] {
  const warnings = blocked.slice(0, MAX_BLOCKED_WARNINGS).map((url) => {
    const cut = url.length > MAX_WARNING_URL_CHARS ? `${url.slice(0, MAX_WARNING_URL_CHARS)}...` : url;
    return `the page requested ${escapeControls(cut)}; the browser stage refused the request`;
  });
  const shown = Math.min(blocked.length, MAX_BLOCKED_WARNINGS);
  if (total > shown) {
    warnings.push(`the browser stage refused ${total - shown} more requests`);
  }
  return warnings;
}
