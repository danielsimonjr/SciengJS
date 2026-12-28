/**
 * Async MathML-to-SVG drawing with on-demand dynamic font loading and shared SVG output reuse.
 * This module never imports `./font-ranges.ts`, so worker renders pay only for the font ranges
 * that the MathML formula actually uses.
 */
import { MathML } from "@mathjax/src/js/input/mathml.js";
import { mathjax } from "@mathjax/src/js/mathjax.js";
import { options as entityOptions } from "@mathjax/src/js/util/Entities.js";
import { isRenderError, RenderError } from "../errors.ts";
import { sanitizeSvg } from "../svg/safe.ts";
import { MATHML_ATTRIBUTES } from "./mathml.ts";
import { sharedAdaptor } from "./adaptor.ts";
import { resetSharedSvgOutput, sharedSvgOutput, svgOutputGeneration } from "./runtime.ts";
import { rejectFontFallback, standaloneSvg } from "./svg-post.ts";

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

/** Turns a serialized MathJax container from MathML into a sanitized standalone SVG and filtered warnings. */
export function finishMathmlSvg(container: string): MathmlSvg {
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

type MathmlDoc = ReturnType<typeof mathjax.document>;
let cachedMathmlDoc: { gen: number; doc: MathmlDoc } | undefined;

/** Returns a shared MathML MathJax document backed by `sharedSvgOutput(eagerAllRanges)`. */
export function sharedMathmlDocument(eagerAllRanges: boolean): MathmlDoc {
  const output = sharedSvgOutput(eagerAllRanges);
  const gen = svgOutputGeneration();
  if (cachedMathmlDoc === undefined || cachedMathmlDoc.gen !== gen) {
    cachedMathmlDoc = { gen, doc: mathjax.document("", { InputJax: new MathML(), OutputJax: output }) };
  }
  return cachedMathmlDoc.doc;
}

/**
 * Draws checked MathML text to a standalone SVG asynchronously, loading only the dynamic font ranges
 * referenced by the formula. Used by the worker backend (`mathmlRequestToSvg`).
 */
export async function drawMathmlAsync(checked: string): Promise<MathmlSvg> {
  entityOptions.loadMissingEntities = false;
  const adaptor = sharedAdaptor();
  const doc = sharedMathmlDocument(false);
  let container: string;
  try {
    container = await mathjax.handleRetriesFor(() => adaptor.serializeXML(doc.convert(checked, {})));
  } catch (err) {
    cachedMathmlDoc = undefined;
    resetSharedSvgOutput();
    if (isRenderError(err) || err instanceof RangeError) throw err;
    throw new RenderError("E_INPUT", `MathJax cannot read the MathML source: ${err instanceof Error ? err.message : String(err)}`);
  }
  return finishMathmlSvg(container);
}
