import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { sourceText } from "../graph/text.ts";
import { readLenient, routesToBrowser } from "./common.ts";
import { drawMermaidInBrowser } from "./browser.ts";
import { renderMermaidSvg } from "./render.ts";
import { sanitizeSvg } from "../svg/safe.ts";

/**
 * Renders one Mermaid source to SVG. A native diagram goes through the native layouts. Any other Mermaid type goes
 * through the browser stage. The worker calls this function for the mermaid:svg pair.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const source = sourceText(request.source);
  if (routesToBrowser(source)) {
    readLenient(request.options, []);
    const out = await drawMermaidInBrowser(source, "svg", request.settings);
    const clean = sanitizeSvg(new TextDecoder().decode(out.bytes));
    return { bytes: new TextEncoder().encode(clean.svg), warnings: [...out.warnings, ...clean.warnings], backend: out.backend };
  }
  const result = await renderMermaidSvg(source, request.options);
  return { bytes: new TextEncoder().encode(result.svg), warnings: result.warnings };
}
