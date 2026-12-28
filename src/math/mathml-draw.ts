import { MathML } from "@mathjax/src/js/input/mathml.js";
import { mathjax } from "@mathjax/src/js/mathjax.js";
import { options as entityOptions } from "@mathjax/src/js/util/Entities.js";
import { isRenderError, RenderError } from "../errors.ts";
import "./font-ranges.ts";
import { readMathml } from "./mathml.ts";
import { finishMathmlSvg, type MathmlSvg } from "./mathml-draw-async.ts";
import { sharedAdaptor } from "./adaptor.ts";
import { resetSharedSvgOutput, sharedSvgOutput } from "./runtime.ts";

export type { MathmlSvg } from "./mathml-draw-async.ts";

/**
 * Draws checked MathML text to a standalone SVG with the glyphs as paths. The text must come from `readMathml`: this
 * function checks no element and no attribute. MathJax reads the text with its MathML input and draws it with the font
 * of the math input. A fault that MathJax finds rejects with E_INPUT. A character that the math font holds no glyph
 * for rejects with E_UNSUPPORTED. The SVG goes through the sanitiser.
 */
export function drawMathml(checked: string): MathmlSvg {
  // The checked text holds only the five entities that MathJax knows. The load of an entity file stays off as a second guard.
  entityOptions.loadMissingEntities = false;
  const adaptor = sharedAdaptor();
  const output = sharedSvgOutput(true);
  let container: string;
  try {
    const doc = mathjax.document("", { InputJax: new MathML(), OutputJax: output });
    container = adaptor.serializeXML(doc.convert(checked, {}));
  } catch (err) {
    resetSharedSvgOutput();
    // A full call stack keeps its type, so the worker maps it to E_LIMIT.
    if (isRenderError(err) || err instanceof RangeError) throw err;
    throw new RenderError("E_INPUT", `MathJax cannot read the MathML source: ${err instanceof Error ? err.message : String(err)}`);
  }
  return finishMathmlSvg(container);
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
