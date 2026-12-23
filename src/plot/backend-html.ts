import { plotlyPageHtml } from "../browser/page.ts";
import { PLOTLY_CDN_URL, PLOTLY_SRI } from "../browser/pinned.ts";
import { FORBIDDEN_CHAR_WARNING, holdsForbiddenChar } from "../svg/safe.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { plotInput } from "./backend-svg.ts";
import { readPlotFigure } from "./reader.ts";

/** Renders plot, csv, tsv, touchstone or jcamp to html: one standalone page that loads the pinned Plotly build and draws the figure. The page title is the figure title, or "plot". */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { source, lenient, warnings: first } = plotInput(request, ["lenient"]);
  const { figure, warnings } = readPlotFigure(source, { lenient });
  const title = (figure.layout.title as { text?: unknown } | undefined)?.text;
  const html = plotlyPageHtml(figure, PLOTLY_CDN_URL, PLOTLY_SRI, typeof title === "string" && title !== "" ? title : "plot");
  // The page title takes the replacement character. The figure data keeps each character as a JSON escape.
  const chars = holdsForbiddenChar(title) ? [FORBIDDEN_CHAR_WARNING] : [];
  return { bytes: new TextEncoder().encode(html), warnings: [...first, ...warnings, ...chars] };
}
