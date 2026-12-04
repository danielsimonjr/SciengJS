import { RenderError } from "../errors.ts";
import { FORBIDDEN_CHAR_WARNING, sanitizeSvg, xmlSafe } from "../svg/safe.ts";
import { stripImageAttributes } from "./image.ts";

type VizModule = typeof import("@viz-js/viz");
type Viz = Awaited<ReturnType<VizModule["instance"]>>;

let vizInstancePromise: Promise<Viz> | undefined;

async function createVizInstance(): Promise<Viz> {
  const viz = await import("@viz-js/viz");
  return viz.instance();
}

function vizInstance(): Promise<Viz> {
  if (vizInstancePromise === undefined) {
    vizInstancePromise = createVizInstance();
  }
  return vizInstancePromise;
}

/** The SVG of a DOT graph, and the warnings of the render. */
export interface DotSvgResult {
  svg: string;
  warnings: string[];
}

/** The warning of one attribute that the source scanner removed. */
function removalWarning(key: string, line: number, value: string): string {
  if (key === "image") return `line ${line}: image attribute "${value}" removed; the graph stage reads no image file`;
  if (key === "stylesheet") return `line ${line}: stylesheet attribute "${value}" removed; the graph stage links no external style sheet`;
  return `line ${line}: ${key} attribute removed; a font name holds only letters, digits, space and the characters , . _ + -`;
}

/**
 * Renders a DOT source to SVG with the viz library. Each character that XML 1.0 forbids becomes U+FFFD first. Image and
 * stylesheet attributes and unsafe font names are removed before layout, and the SVG goes through the output sanitiser.
 * A syntax error rejects with E_INPUT. The viz instance is a parameter so that a test can fail it.
 */
export async function dotToSvg(source: string, getViz: () => Promise<Viz> = vizInstance): Promise<DotSvgResult> {
  const warnings: string[] = [];
  const safe = xmlSafe(source);
  if (safe !== source) warnings.push(FORBIDDEN_CHAR_WARNING);
  const stripped = stripImageAttributes(safe);
  for (const removed of stripped.removed) warnings.push(removalWarning(removed.key, removed.line, removed.file));

  const viz = await getViz();
  const result = viz.render(stripped.source, { format: "svg" });

  if (result.status === "failure") {
    const error = result.errors.find((entry) => entry.level === "error") ?? result.errors[0];
    const message = error?.message ?? "graphviz failed and gave no error message";
    const lineMatch = /line (\d+)/.exec(message);
    throw new RenderError("E_INPUT", message, lineMatch === null ? undefined : { line: Number(lineMatch[1]) });
  }

  for (const entry of result.errors) {
    warnings.push(
      entry.level === "warning" ? "graphviz warning: " + entry.message : "graphviz message: " + entry.message,
    );
  }

  const clean = sanitizeSvg(result.output);
  for (const warning of clean.warnings) if (!warnings.includes(warning)) warnings.push(warning);
  return { svg: clean.svg, warnings };
}
