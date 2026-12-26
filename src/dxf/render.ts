import { RenderError } from "../errors.ts";
import { FORBIDDEN_CHAR_WARNING, holdsForbiddenChar, sanitizeSvg } from "../svg/safe.ts";
import { DXF_MAX_SIDE, DXF_MIN_SIDE, drawDxf, type DxfPage } from "./draw.ts";
import { expandDrawing } from "./expand.ts";
import { readDxf } from "./reader.ts";

/** The options of one DXF render: the page, and the layers to draw. */
export interface DxfRenderOptions extends DxfPage {
  /** The names of the layers to draw. Without it, each layer draws that is on and not frozen. */
  layers?: string[];
}

/** The SVG text, the size in CSS pixels and the warnings of one DXF render. */
export interface DxfSvg {
  svg: string;
  width: number;
  height: number;
  warnings: string[];
}

/** Reads one side of the page. A value that is not a whole number inside the limits rejects with E_INPUT. */
function readSide(options: Record<string, unknown>, name: "width" | "height"): number | undefined {
  const value = options[name];
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value < DXF_MIN_SIDE || value > DXF_MAX_SIDE) {
    throw new RenderError("E_INPUT", `option ${name} must be a whole number from ${DXF_MIN_SIDE} to ${DXF_MAX_SIDE}`);
  }
  return value;
}

/** Reads the options `width`, `height` and `layers` of a request. A bad value rejects with E_INPUT. */
export function readDxfPage(options: Record<string, unknown>): DxfRenderOptions {
  const width = readSide(options, "width");
  const height = readSide(options, "height");
  const page: DxfRenderOptions = { ...(width === undefined ? {} : { width }), ...(height === undefined ? {} : { height }) };
  if (options.layers !== undefined) {
    const names = typeof options.layers === "string" ? options.layers.split(",").map((name) => name.trim()) : [""];
    if (names.includes("")) throw new RenderError("E_INPUT", "option layers must be a list of layer names with a comma between the names");
    page.layers = names;
  }
  return page;
}

/**
 * Renders one DXF source to SVG: the reader, the block expansion, the drawing, then the sanitiser of the SVG output.
 * The warnings of the reader come first. A text with a character that XML forbids gives one more warning.
 */
export function renderDxfSvg(source: string | Uint8Array, options: DxfRenderOptions): DxfSvg {
  const drawing = readDxf(source);
  for (const name of options.layers ?? []) {
    if (!drawing.layers.has(name)) throw new RenderError("E_INPUT", `option layers names the layer ${name}, and the drawing has no such layer`);
  }
  const expansion = expandDrawing(drawing, options.layers === undefined ? undefined : new Set(options.layers));
  const drawn = drawDxf(expansion.shapes, options);
  const clean = sanitizeSvg(drawn.svg);
  const warnings = [...drawing.warnings, ...expansion.warnings, ...clean.warnings];
  if (holdsForbiddenChar(expansion.shapes.map((shape) => (shape.kind === "text" ? shape.text : ""))) && !warnings.includes(FORBIDDEN_CHAR_WARNING)) warnings.push(FORBIDDEN_CHAR_WARNING);
  return { svg: clean.svg, width: drawn.width, height: drawn.height, warnings };
}
