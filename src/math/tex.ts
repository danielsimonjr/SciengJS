import { mathjax } from "@mathjax/src/js/mathjax.js";
import { TeX } from "@mathjax/src/js/input/tex.js";
import { STATE } from "@mathjax/src/js/core/MathItem.js";
import "@mathjax/src/js/input/tex/base/BaseConfiguration.js";
import "@mathjax/src/js/input/tex/ams/AmsConfiguration.js";
import "@mathjax/src/js/input/tex/boldsymbol/BoldsymbolConfiguration.js";
import "@mathjax/src/js/input/tex/color/ColorConfiguration.js";
import "@mathjax/src/js/input/tex/mhchem/MhchemConfiguration.js";
import { RenderError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { count } from "../scan-work.ts";
import { serializeLiteXml, sharedAdaptor } from "./adaptor.ts";
import { resetSharedSvgOutput, sharedSvgOutput, svgOutputGeneration } from "./runtime.ts";
import { rejectFontFallback, standaloneSvg } from "./svg-post.ts";
import { fixedWidthSvg, isFullWidth } from "./tag.ts";

export { exToPx, rejectFontFallback, standaloneSvg } from "./svg-post.ts";

/** The TeX packages that this build holds. Each one is imported above; no other package loads. */
export const MATH_PACKAGES: readonly string[] = ["base", "ams", "boldsymbol", "color", "mhchem"];

/** Options of one math render. */
export interface MathOptions {
  /** True for display style (a block), false for inline. */
  display: boolean;
  /** The cap of the sum of the \ce and \pu argument lengths, in characters. No cap when absent. */
  maxChemChars?: number;
}

/** Matches one `\require{...}` command and captures its package list. */
const REQUIRE = /\\require\s*\{([^}]*)\}/g;

/**
 * Removes each `\require{...}` command from the source and returns the rest. The build loads every
 * held package before the render and holds no require package, so a `\require` of held packages is a
 * no-op. A `\require` of a package that this build does not hold rejects with E_UNSUPPORTED and names
 * the package. MathJax never fetches a package.
 */
export function stripRequires(source: string): string {
  if (!source.includes("\\require")) return source;
  for (const match of source.matchAll(REQUIRE)) {
    for (const raw of match[1]!.split(",")) {
      const name = raw.trim();
      if (name !== "" && !MATH_PACKAGES.includes(name)) {
        throw new RenderError("E_UNSUPPORTED", `the math stage does not hold the package ${name}`);
      }
    }
  }
  return source.replace(REQUIRE, "");
}

/**
 * Reads the source once and returns the sum of the argument lengths of every \ce and \pu command. A braced argument
 * counts with its braces, up to the brace that closes it (or up to the end of the source). An argument without braces
 * counts one character. Throws E_LIMIT when the depth passes `maxNesting` or the sum passes `maxChemChars`.
 */
function scanTex(source: string, maxNesting: number, maxChemChars: number): number {
  const len = source.length;
  let depth = 0;
  let i = 0;
  let chem = 0;
  // The depth at which the open \ce or \pu argument started, or -1 outside an argument.
  let chemDepth = -1;
  let chemPending = false;
  while (i < len) {
    const code = source.charCodeAt(i);
    let step = 1;
    let isChemCmd = false;
    if (code === 92 /* \ */) {
      let end = i + 1;
      const maxEnd = Math.min(i + 8, len);
      while (end < maxEnd) {
        const c = source.charCodeAt(end);
        if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) end++;
        else break;
      }
      const wordLen = end - i;
      if (wordLen === 1) {
        step = 2;
      } else {
        step = wordLen;
        if (wordLen === 5 && source.startsWith("\\left", i)) {
          depth += 1;
        } else if (wordLen === 6 && source.startsWith("\\begin", i)) {
          depth += 1;
          // The name of an environment, as in \begin{matrix}, is part of the command and adds no level.
          if (source.charCodeAt(i + step) === 123 /* { */) {
            const close = source.indexOf("}", i + step);
            step = close < 0 ? len - i : close + 1 - i;
          }
        } else if (wordLen === 6 && source.startsWith("\\right", i)) {
          depth -= 1;
        } else if (wordLen === 4 && source.startsWith("\\end", i)) {
          depth -= 1;
          if (source.charCodeAt(i + step) === 123 /* { */) {
            const close = source.indexOf("}", i + step);
            step = close < 0 ? len - i : close + 1 - i;
          }
        } else if (wordLen === 3 && (source.startsWith("\\ce", i) || source.startsWith("\\pu", i))) {
          isChemCmd = true;
        }
      }
    } else if (code === 123 /* { */) {
      depth += 1;
    } else if (code === 125 /* } */) {
      depth -= 1;
    }
    if (depth > maxNesting) throw nestingError("math source");
    if (step > len - i) step = len - i;
    if (chemPending && code !== 32 && code !== 9 && code !== 10 && code !== 13) {
      chemPending = false;
      if (code === 123 /* { */) chemDepth = depth;
      else chem += 1;
    }
    if (chemDepth >= 0) {
      chem += step;
      if (depth < chemDepth) chemDepth = -1;
    }
    if (chem > maxChemChars) {
      throw new RenderError("E_LIMIT", `the \\ce and \\pu arguments of the math source hold more than ${maxChemChars} characters (maxChemChars)`, { limit: "maxChemChars" });
    }
    if (chemDepth < 0 && isChemCmd) chemPending = true;
    count(step);
    i += step;
  }
  return chem;
}

/** Returns the sum of the argument lengths of every \ce and \pu command of a math source, braces included. */
export function chemArgumentChars(source: string): number {
  return scanTex(source, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
}

/**
 * Rejects with E_LIMIT a math source that nests deeper than MAX_NESTING levels. A level is a group in braces, a
 * \left and \right pair or an environment. The check reads each character once, before MathJax parses the source, so
 * no source can fill the call stack of the parser or make it pay a cost that grows with the square of the depth.
 * An escaped brace is not a group. The same pass rejects with E_LIMIT a source whose \ce and \pu arguments hold more
 * than `maxChemChars` characters in sum, because mhchem pays a cost that grows with the square of an argument length.
 */
export function checkTexNesting(source: string, maxChemChars = Number.POSITIVE_INFINITY): void {
  scanTex(source, MAX_NESTING, maxChemChars);
}

/** Token map names populated by user-defined macros, delimiters, and environments (via ams/newcommand). */
const USER_TEX_MAPS = ["new-Delimiter", "new-Command", "new-Environment"] as const;

/** A reusable TeX input jax paired with per-call error tracking and full state reset. */
export interface TexReader {
  readonly input: InstanceType<typeof TeX>;
  readonly rejectInputError: () => void;
  readonly reset: () => void;
}

/** Clears tags, labels, equation counters, user colors, and user-defined macros/delimiters/environments on a TeX jax. */
function resetTexInput(input: InstanceType<typeof TeX>): void {
  input.reset(0);
  const colorPkg = input.parseOptions.packageData.get("color") as { model?: { userColors?: Map<string, string> } } | undefined;
  if (colorPkg?.model?.userColors !== undefined && colorPkg.model.userColors.size > 0) {
    colorPkg.model.userColors.clear();
  }
  for (const name of USER_TEX_MAPS) {
    const tokenMap = input.parseOptions.handlers.retrieve(name) as { map?: Map<string, unknown> } | undefined;
    if (tokenMap?.map !== undefined && tokenMap.map.size > 0) {
      tokenMap.map.clear();
    }
  }
}

/** The TeX input of MathJax with the packages of this build. It keeps the first input error of a conversion. */
export function texReader(): TexReader {
  let inputError: string | undefined;
  const input = new TeX({
    packages: [...MATH_PACKAGES],
    formatError: (jax: { formatError: (err: Error) => unknown }, err: Error) => {
      inputError ??= err.message;
      return jax.formatError(err);
    },
  });
  const rejectInputError = (): void => {
    if (inputError !== undefined) throw new RenderError("E_INPUT", `TeX input error: ${inputError}`);
  };
  const reset = (): void => {
    inputError = undefined;
    resetTexInput(input);
  };
  return { input, rejectInputError, reset };
}

type TexDoc = ReturnType<typeof mathjax.document>;
let cachedTexOnly: { reader: TexReader; doc: TexDoc } | undefined;
let cachedTexSvg: { gen: number; reader: TexReader; doc: TexDoc } | undefined;

/** Returns a shared TeX-only MathJax document (no SVG output jax) with its reader reset before use. */
export function sharedTexOnlyDocument(): { reader: TexReader; doc: TexDoc } {
  if (cachedTexOnly === undefined) {
    const reader = texReader();
    const doc = mathjax.document("", { InputJax: reader.input });
    cachedTexOnly = { reader, doc };
  }
  cachedTexOnly.reader.reset();
  return cachedTexOnly;
}

function sharedTexSvgDocument(): { reader: TexReader; doc: TexDoc } {
  const output = sharedSvgOutput(false);
  const gen = svgOutputGeneration();
  if (cachedTexSvg === undefined || cachedTexSvg.gen !== gen) {
    const reader = texReader();
    const doc = mathjax.document("", { InputJax: reader.input, OutputJax: output });
    cachedTexSvg = { gen, reader, doc };
  }
  return cachedTexSvg;
}

/**
 * Checks LaTeX math with the nesting scan, the package check and the TeX parser of MathJax. It makes no SVG. Rejects
 * with the error that `mathToSvg` gives for the same fault: E_LIMIT, E_UNSUPPORTED or E_INPUT. MathJax stops at its
 * first error. A glyph that the math font does not hold is not found, because only the SVG output shows it.
 */
export async function checkMath(source: string, options: MathOptions): Promise<void> {
  checkTexNesting(source, options.maxChemChars);
  const tex = stripRequires(source);
  sharedAdaptor();
  const { reader, doc } = sharedTexOnlyDocument();
  doc.convert(tex, { display: options.display, end: STATE.COMPILED });
  reader.rejectInputError();
}

/**
 * Renders LaTeX math to a standalone SVG with the glyphs as paths. The XML serializer escapes `<`, `>`,
 * `&` and `"` in the attribute values, so the TeX source in the data-latex attributes keeps the SVG
 * well-formed. Rejects with E_INPUT or E_UNSUPPORTED.
 */
export async function mathToSvg(source: string, options: MathOptions): Promise<string> {
  checkTexNesting(source, options.maxChemChars);
  const tex = stripRequires(source);
  sharedAdaptor();
  const { reader, doc } = sharedTexSvgDocument();
  let container: string;
  try {
    container = await mathjax.handleRetriesFor(() => {
      reader.reset();
      const node = doc.convert(tex, { display: options.display });
      reader.rejectInputError();
      return serializeLiteXml(node);
    });
  } catch (err) {
    if (!(err instanceof RenderError)) {
      cachedTexSvg = undefined;
      resetSharedSvgOutput();
    } else {
      reader.reset();
    }
    throw err;
  }
  const svg = standaloneSvg(isFullWidth(container) ? fixedWidthSvg(container) : container);
  rejectFontFallback(svg);
  return svg;
}
