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
import { sharedAdaptor } from "./adaptor.ts";
import { resetSharedSvgOutput, sharedSvgOutput } from "./runtime.ts";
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

/** The commands that open and close a level of the TeX parser of MathJax, as \left and \right do. */
const OPENERS = ["\\left", "\\begin"];
const CLOSERS = ["\\right", "\\end"];

/** The commands whose argument goes to the mhchem parser. */
const CHEM_COMMANDS = ["\\ce", "\\pu"];

/**
 * Reads the source once and returns the sum of the argument lengths of every \ce and \pu command. A braced argument
 * counts with its braces, up to the brace that closes it (or up to the end of the source). An argument without braces
 * counts one character. Throws E_LIMIT when the depth passes `maxNesting` or the sum passes `maxChemChars`.
 */
function scanTex(source: string, maxNesting: number, maxChemChars: number): number {
  let depth = 0;
  let i = 0;
  let chem = 0;
  // The depth at which the open \ce or \pu argument started, or -1 outside an argument.
  let chemDepth = -1;
  let chemPending = false;
  while (i < source.length) {
    const ch = source[i]!;
    let step = 1;
    let word: string | undefined;
    if (ch === "\\") {
      word = /^\\[A-Za-z]+/.exec(source.slice(i, i + 8))?.[0];
      if (word !== undefined && OPENERS.includes(word)) depth += 1;
      else if (word !== undefined && CLOSERS.includes(word)) depth -= 1;
      step = word === undefined ? 2 : word.length;
      // The name of an environment, as in \begin{matrix}, is part of the command and adds no level.
      if ((word === "\\begin" || word === "\\end") && source[i + step] === "{") {
        const close = source.indexOf("}", i + step);
        step = close < 0 ? source.length - i : close + 1 - i;
      }
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
    }
    if (depth > maxNesting) throw nestingError("math source");
    step = Math.min(step, source.length - i);
    if (chemPending && ch !== " " && ch !== "\t" && ch !== "\n" && ch !== "\r") {
      chemPending = false;
      if (ch === "{") chemDepth = depth;
      else chem += 1;
    }
    if (chemDepth >= 0) {
      chem += step;
      if (depth < chemDepth) chemDepth = -1;
    }
    if (chem > maxChemChars) {
      throw new RenderError("E_LIMIT", `the \\ce and \\pu arguments of the math source hold more than ${maxChemChars} characters (maxChemChars)`, { limit: "maxChemChars" });
    }
    if (chemDepth < 0 && word !== undefined && CHEM_COMMANDS.includes(word)) chemPending = true;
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

/** The TeX input of MathJax with the packages of this build. It keeps the first input error of a conversion. */
export function texReader(): { input: InstanceType<typeof TeX>; rejectInputError: () => void } {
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
  return { input, rejectInputError };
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
  const reader = texReader();
  const doc = mathjax.document("", { InputJax: reader.input });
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
  const adaptor = sharedAdaptor();
  const output = sharedSvgOutput(false);
  let container: string;
  try {
    container = await mathjax.handleRetriesFor(() => {
      const reader = texReader();
      const doc = mathjax.document("", { InputJax: reader.input, OutputJax: output });
      const node = doc.convert(tex, { display: options.display });
      reader.rejectInputError();
      return adaptor.serializeXML(node);
    });
  } catch (err) {
    if (!(err instanceof RenderError)) resetSharedSvgOutput();
    throw err;
  }
  const svg = standaloneSvg(isFullWidth(container) ? fixedWidthSvg(container) : container);
  rejectFontFallback(svg);
  return svg;
}
