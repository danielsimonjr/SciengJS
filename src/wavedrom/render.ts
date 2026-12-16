import { FORBIDDEN_CHAR_WARNING, holdsForbiddenChar, sanitizeSvg } from "../svg/safe.ts";
import { drawWaveDiagram } from "./draw.ts";
import { readWaveJson } from "./reader.ts";

/** The SVG text, the size in CSS pixels and the warnings of one WaveDrom render. */
export interface WavedromSvg {
  svg: string;
  width: number;
  height: number;
  warnings: string[];
}

/**
 * Renders one WaveJSON source to SVG: the reader, the drawing, then the sanitiser of the SVG output. The warnings of
 * the reader come first. A text of the source with a character that XML forbids gives one more warning.
 */
export function renderWavedromSvg(source: string): WavedromSvg {
  const diagram = readWaveJson(source);
  const drawing = drawWaveDiagram(diagram);
  const clean = sanitizeSvg(drawing.svg);
  const warnings = [...diagram.warnings, ...clean.warnings];
  if (holdsForbiddenChar(diagram.rows) && !warnings.includes(FORBIDDEN_CHAR_WARNING)) warnings.push(FORBIDDEN_CHAR_WARNING);
  return { svg: clean.svg, width: drawing.width, height: drawing.height, warnings };
}
