import { RenderError } from "../errors.ts";
import { sanitizeSvg } from "../svg/safe.ts";
import type { BackendOutput, BackendSettings, WorkerJob } from "../worker/protocol.ts";
import type { InputType } from "../types.ts";

/** The fence languages that are diagram blocks. Each one is an input type with an svg pair that needs no browser. */
export const DIAGRAM_LANGUAGES = ["dot", "mermaid", "math", "sysml", "plot", "wavedrom"] as const;

/** One fence language of a diagram block. */
export type DiagramLanguage = (typeof DIAGRAM_LANGUAGES)[number];

/** The SVG of one diagram block with the warnings of its stage. */
export interface DiagramSvg {
  svg: string;
  warnings: string[];
}

/** Draws one diagram block. The document builder takes this function as an argument, so a test can give another one. */
export type DrawBlock = (language: DiagramLanguage, source: string, settings: BackendSettings, allowLinks?: boolean) => Promise<DiagramSvg>;

/** The diagram language of a fence language, or undefined for a normal code block. The case of the letters does not count. */
export function diagramLanguage(language: string): DiagramLanguage | undefined {
  const lower = language.toLowerCase();
  return (DIAGRAM_LANGUAGES as readonly string[]).includes(lower) ? (lower as DiagramLanguage) : undefined;
}

/**
 * The sanitiser warning of a `data-latex` attribute. MathJax writes the TeX source of each node into that attribute. The
 * sanitiser removes a value with a backslash. The drawing does not change, so the document gives no warning for it.
 */
const MATH_SOURCE_REMOVED = /^an attribute data-latex of \S+ was removed$/;

type Backend = { render: (request: WorkerJob["request"]) => Promise<BackendOutput> };

/** The svg backend of each diagram language. A backend loads on the first block of its language. */
const BACKENDS: Record<DiagramLanguage, () => Promise<Backend>> = {
  dot: () => import("../graph/backend-svg.ts"),
  mermaid: () => import("../mermaid/backend-svg.ts"),
  math: () => import("../math/backend-svg.ts"),
  sysml: () => import("../sysml/backend-svg.ts"),
  plot: () => import("../plot/backend-svg.ts"),
  wavedrom: () => import("../wavedrom/backend-svg.ts"),
};

/**
 * Draws one diagram block with the svg backend of its stage. The call runs in the worker of the document: it starts no
 * worker and no browser. A Mermaid type that needs the browser stage rejects with E_UNSUPPORTED. The SVG goes through
 * the sanitiser again. Offline documents can limit links to fragments.
 */
export const drawBlock: DrawBlock = async (language, source, settings, allowLinks = true) => {
  if (language === "mermaid") {
    const { routesToBrowser } = await import("../mermaid/common.ts");
    if (routesToBrowser(source)) {
      throw new RenderError("E_UNSUPPORTED", "a mermaid block of a document takes the class, state and sequence diagrams only");
    }
  }
  const backend = await BACKENDS[language]();
  const out = await backend.render({ type: language satisfies InputType, format: "svg", source, options: {}, settings });
  const clean = sanitizeSvg(new TextDecoder().decode(out.bytes), { allowLinks });
  return { svg: clean.svg, warnings: [...(out.warnings ?? []), ...clean.warnings.filter((warning) => !MATH_SOURCE_REMOVED.test(warning))] };
};
