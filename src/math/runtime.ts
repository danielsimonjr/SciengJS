/**
 * Shared MathJax adaptor and SVG output jax for the math stage.
 *
 * Reusing the registered liteAdaptor prevents handler accumulation across calls, and reusing the
 * `SVG({ fontCache: "none" })` instance avoids reconstructing the NewCM font tables on every render
 * while keeping per-call input isolation (fresh TeX or MathML input per call).
 */
import { SVG } from "@mathjax/src/js/output/svg.js";
import { defineMhchemVariant, enableDynamicFontLoading, loadFontRanges } from "./font-lazy.ts";

let cachedSvgOutput: InstanceType<typeof SVG> | undefined;
let allRangesApplied = false;
let outputGeneration = 0;

/** Returns the generation counter of the shared SVG output jax, incremented on each reset. */
export function svgOutputGeneration(): number {
  return outputGeneration;
}

/**
 * Returns the shared SVG output jax (`fontCache: "none"`) with the mhchem variant defined.
 * When `eagerAllRanges` is true, copies every registered dynamic range into the font instance
 * (for synchronous callers that imported `./font-ranges.ts`). Otherwise installs the allow-listed
 * on-demand dynamic loader so async renders load only the ranges they touch.
 */
export function sharedSvgOutput(eagerAllRanges: boolean): InstanceType<typeof SVG> {
  if (cachedSvgOutput === undefined) {
    const output = new SVG({ fontCache: "none" });
    if (eagerAllRanges) {
      loadFontRanges(output.font);
      allRangesApplied = true;
    } else {
      enableDynamicFontLoading();
    }
    defineMhchemVariant(output.font);
    cachedSvgOutput = output;
  } else if (eagerAllRanges && !allRangesApplied) {
    loadFontRanges(cachedSvgOutput.font);
    allRangesApplied = true;
  }
  return cachedSvgOutput;
}

/** Drops the cached SVG output jax after an unexpected conversion failure so the next call starts clean. */
export function resetSharedSvgOutput(): void {
  cachedSvgOutput = undefined;
  allRangesApplied = false;
  outputGeneration += 1;
}
