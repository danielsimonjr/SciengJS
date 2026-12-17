import { liteAdaptor } from "@mathjax/src/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "@mathjax/src/js/handlers/html.js";
import { MathML } from "@mathjax/src/js/input/mathml.js";
import { mathjax } from "@mathjax/src/js/mathjax.js";
import { SVG } from "@mathjax/src/js/output/svg.js";
import { options as entityOptions } from "@mathjax/src/js/util/Entities.js";
import { isRenderError, RenderError } from "../errors.ts";
import { sanitizeSvg } from "../svg/safe.ts";
import { defineMhchemVariant, loadFontRanges } from "./font-ranges.ts";
import { MATHML_ATTRIBUTES, readMathml } from "./mathml.ts";
import { rejectFontFallback, standaloneSvg } from "./tex.ts";

/** The SVG text and the warnings of one MathML render. */
export interface MathmlSvg {
  svg: string;
  warnings: string[];
}

/** The message of the `merror` element that MathJax draws for a fault of the tree, or undefined. */
function treeError(container: string): string | undefined {
  if (!container.includes('data-mml-node="merror"')) return undefined;
  return /data-mjx-error="([^"]*)"/.exec(container)?.[1] ?? "the tree holds an error element";
}

/**
 * MathJax copies an attribute to the SVG group of its element when the element defines no such attribute, for example
 * `stretchy` on `mstyle`. The sanitiser removes each copy that is not an SVG attribute, and it warns. The copy is an
 * attribute of the table with a checked value, so its removal is no news for the caller.
 */
const COPY_REMOVED = /^an attribute (\S+) of g was removed$/;

/** Whether a warning of the sanitiser tells of the removal of a copy of a MathML attribute. */
function isCopyWarning(warning: string): boolean {
  const name = COPY_REMOVED.exec(warning)?.[1];
  return name !== undefined && MATHML_ATTRIBUTES[name] !== undefined;
}

/**
 * Draws checked MathML text to a standalone SVG with the glyphs as paths. The text must come from `readMathml`: this
 * function checks no element and no attribute. MathJax reads the text with its MathML input and draws it with the font
 * of the math input. A fault that MathJax finds rejects with E_INPUT. A character that the math font holds no glyph
 * for rejects with E_UNSUPPORTED. The SVG goes through the sanitiser.
 */
export function drawMathml(checked: string): MathmlSvg {
  // The checked text holds only the five entities that MathJax knows. The load of an entity file stays off as a second guard.
  entityOptions.loadMissingEntities = false;
  const adaptor = liteAdaptor();
  RegisterHTMLHandler(adaptor);
  const output = new SVG({ fontCache: "none" });
  loadFontRanges(output.font);
  defineMhchemVariant(output.font);
  let container: string;
  try {
    const doc = mathjax.document("", { InputJax: new MathML(), OutputJax: output });
    container = adaptor.serializeXML(doc.convert(checked, {}));
  } catch (err) {
    // A full call stack keeps its type, so the worker maps it to E_LIMIT.
    if (isRenderError(err) || err instanceof RangeError) throw err;
    throw new RenderError("E_INPUT", `MathJax cannot read the MathML source: ${err instanceof Error ? err.message : String(err)}`);
  }
  const fault = treeError(container);
  if (fault !== undefined) throw new RenderError("E_INPUT", `MathJax cannot read the MathML source: ${fault}`);
  let svg: string;
  try {
    svg = standaloneSvg(container);
  } catch (err) {
    if (isRenderError(err) && err.code === "E_INTERNAL") {
      throw new RenderError("E_INPUT", "the MathML source gives a drawing with no size; examine the attribute values");
    }
    throw err;
  }
  rejectFontFallback(svg);
  const clean = sanitizeSvg(svg);
  return { svg: clean.svg, warnings: clean.warnings.filter((warning) => !isCopyWarning(warning)) };
}

/**
 * Renders a MathML source to a standalone SVG: the strict XML reader and the checker of `readMathml`, then MathJax.
 * `maxMathChars` bounds the number of elements and the length of the token text. The default is 8000.
 */
export function mathmlToSvg(source: string, maxMathChars = 8000): MathmlSvg {
  const checked = readMathml(source, maxMathChars);
  const drawn = drawMathml(checked.text);
  return { svg: drawn.svg, warnings: [...checked.warnings, ...drawn.warnings] };
}
