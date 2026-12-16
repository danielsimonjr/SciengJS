import { RenderError } from "../errors.ts";
import { FORBIDDEN_CHAR_WARNING, holdsForbiddenChar, sanitizeSvg } from "../svg/safe.ts";
import { NEWICK_LAYOUTS } from "../options.ts";
import { drawNewickTree, type NewickLayout } from "./draw.ts";
import { readNewick } from "./reader.ts";

/** The SVG text, the size in CSS pixels and the warnings of one Newick render. */
export interface NewickSvg {
  svg: string;
  width: number;
  height: number;
  warnings: string[];
}

/** Reads the option `layout` of a request. The default is `rectangular`. Another value rejects with E_INPUT. */
export function readNewickLayout(options: Record<string, unknown>): NewickLayout {
  const value = options.layout;
  if (value === undefined) return "rectangular";
  if (!(NEWICK_LAYOUTS as readonly unknown[]).includes(value)) throw new RenderError("E_INPUT", "option layout must be rectangular or cladogram");
  return value as NewickLayout;
}

/**
 * Renders one Newick source to SVG: the reader, the drawing, then the sanitiser of the SVG output. The warnings of the
 * layout come first. A name of the source with a character that XML forbids gives one more warning.
 */
export function renderNewickSvg(source: string, layout: NewickLayout): NewickSvg {
  const tree = readNewick(source);
  const drawing = drawNewickTree(tree, layout);
  const clean = sanitizeSvg(drawing.svg);
  const warnings = [...drawing.warnings, ...clean.warnings];
  if (holdsForbiddenChar(tree.nodes) && !warnings.includes(FORBIDDEN_CHAR_WARNING)) warnings.push(FORBIDDEN_CHAR_WARNING);
  return { svg: clean.svg, width: drawing.width, height: drawing.height, warnings };
}
