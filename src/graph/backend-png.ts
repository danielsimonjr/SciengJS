import { readFileSync, statSync } from "node:fs";
import { MAX_SCALE } from "../browser/input.ts";
import { RenderError } from "../errors.ts";
import { bundledFontPathIn } from "../assets.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { dotToSvg } from "./dot.ts";
import { sourceText } from "./text.ts";
import { isFontFile, svgToPng } from "../raster/index.ts";
import { rasterWarnings } from "../raster/warnings.ts";

interface CachedFont {
  mtimeMs: number;
  size: number;
  bytes: Buffer;
}

const FONT_CACHE = new Map<string, CachedFont>();
const MAX_CACHED_FONTS = 16;

function readFont(path: string, bundled: boolean): Buffer {
  let mtimeMs = -1;
  let size = -1;
  try {
    const st = statSync(path);
    mtimeMs = st.mtimeMs;
    size = st.size;
    const cached = FONT_CACHE.get(path);
    if (cached !== undefined && cached.mtimeMs === mtimeMs && cached.size === size) {
      return cached.bytes;
    }
  } catch {
    FONT_CACHE.delete(path);
    throw bundled
      ? new RenderError("E_STAGE_MISSING", "the bundled raster font is missing: " + path)
      : new RenderError("E_CONFIG", "rasterFont cannot be read: " + path);
  }
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch {
    FONT_CACHE.delete(path);
    throw bundled
      ? new RenderError("E_STAGE_MISSING", "the bundled raster font is missing: " + path)
      : new RenderError("E_CONFIG", "rasterFont cannot be read: " + path);
  }
  if (!isFontFile(bytes)) {
    FONT_CACHE.delete(path);
    throw bundled
      ? new RenderError("E_STAGE_MISSING", "the bundled raster font is not a font: " + path)
      : new RenderError("E_CONFIG", "rasterFont is not a TrueType or OpenType font: " + path);
  }
  if (FONT_CACHE.size >= MAX_CACHED_FONTS) {
    const oldest = FONT_CACHE.keys().next().value;
    if (oldest !== undefined) FONT_CACHE.delete(oldest);
  }
  FONT_CACHE.set(path, { mtimeMs, size, bytes });
  return bytes;
}

/** Reads the font of a render: the rasterFont setting when set, else the bundled font at the given path. */
function fontOf(settings: WorkerJob["request"]["settings"], bundledFontPath: string): Buffer {
  const rasterFont = settings.rasterFont;
  return readFont(rasterFont ?? bundledFontPath, rasterFont === undefined);
}

/** Reads the option scale of a png. An absent value gives 1. A value that is not a finite number above 0 rejects with E_INPUT. */
export function readScale(options: Record<string, unknown>): number {
  const value: unknown = options.scale;
  if (value === undefined) return 1;
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  throw new RenderError("E_INPUT", "option scale must be a finite number greater than 0");
}

/** Reads the option scale of a png that a backend takes up to MAX_SCALE: readScale, then the upper limit, which rejects with E_INPUT. */
export function readCappedScale(options: Record<string, unknown>): number {
  const scale = readScale(options);
  if (scale > MAX_SCALE) throw new RenderError("E_INPUT", `option scale must not be more than ${MAX_SCALE}`);
  return scale;
}

/** Renders dot to png: the SVG of the graph, then the PNG of that SVG at the option scale. The bundled font comes from the assets folder named in the settings. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  return renderPng(request, bundledFontPathIn(request.settings.assetsUrl));
}

/** Renders dot to png with the bundled font at the given path. The path is a parameter so that a test can name a missing or invalid bundled font. */
export async function renderPng(request: WorkerJob["request"], bundledFontPath: string): Promise<BackendOutput> {
  const options = request.options;
  for (const key of Object.keys(options)) {
    if (key !== "scale") {
      throw new RenderError("E_INPUT", "dot to png takes no option " + key);
    }
  }
  const scale = readScale(options);

  const font = fontOf(request.settings, bundledFontPath);

  const dot = await dotToSvg(sourceText(request.source));
  const bytes = await svgToPng(dot.svg, {
    scale,
    maxMemoryMb: request.settings.maxMemoryMb,
    font,
    assetsUrl: request.settings.assetsUrl,
  });
  return { bytes, warnings: [...dot.warnings, ...rasterWarnings(dot.svg, font)] };
}

/**
 * Rasterizes one SVG document to PNG at the given scale. The font follows render: the rasterFont setting when set,
 * else the bundled font in the assets folder. The Mermaid PNG backend uses this function.
 */
export async function svgDocumentToPng(svg: string, request: Pick<WorkerJob["request"], "settings">, scale = 1): Promise<BackendOutput> {
  const font = fontOf(request.settings, bundledFontPathIn(request.settings.assetsUrl));
  const bytes = await svgToPng(svg, {
    scale,
    maxMemoryMb: request.settings.maxMemoryMb,
    font,
    assetsUrl: request.settings.assetsUrl,
  });
  return { bytes, warnings: rasterWarnings(svg, font) };
}

/**
 * Renders a backend whose stage draws one SVG document: the option scale is read and checked first, the draw step gets the
 * other options, and the raster stage turns the SVG into a PNG at the scale. The warnings of the draw step come first.
 * The sysml, tikz and native Mermaid PNG backends use this function.
 */
export async function renderSvgStageToPng(
  request: WorkerJob["request"],
  draw: (options: Record<string, unknown>) => Promise<{ svg: string; warnings: string[] }>,
): Promise<BackendOutput> {
  const { scale: _scale, ...rest } = request.options;
  const scale = readCappedScale(request.options);
  const svg = await draw(rest);
  const png = await svgDocumentToPng(svg.svg, request, scale);
  return { bytes: png.bytes, warnings: [...svg.warnings, ...(png.warnings ?? [])] };
}
