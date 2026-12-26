import { numberedSkips } from "../diagnostics.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { plotInput } from "./backend-svg.ts";
import { readJcamp } from "./jcamp.ts";
import { plotToSvg } from "./plotter.ts";
import { readPlotFigure } from "./reader.ts";
import { plotStructure } from "./structure.ts";

/**
 * Renders plot, csv, tsv, touchstone or jcamp to json: the plot schema of the structure output. The reader checks the figure. The
 * plotter then runs and its SVG is dropped, because the plotter finds the faults of the layout. So a figure that
 * rejects for svg rejects here with the same error. The option of plot is lenient only. A `jcamp` source adds the
 * records of its file.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { source, lenient, warnings: first } = plotInput(request, ["lenient"]);
  const { figure, warnings } = readPlotFigure(source, { lenient });
  const drawn = plotToSvg(figure);
  const type = request.type;
  const structure = plotStructure(figure, type === "csv" || type === "tsv" || type === "touchstone" || type === "jcamp" ? type : "plot");
  // plotInput checked the keys and the readers checked the values. A title is already part of the figure.
  if (type === "csv" || type === "tsv") {
    const { x, y, type: trace, header } = request.options;
    Object.assign(structure, { x, y, type: trace, header });
  } else if (type === "touchstone") {
    const { ports, view, params } = request.options;
    Object.assign(structure, { ports, view, params });
  } else if (type === "plot" && request.options.lenient !== undefined) structure.lenient = lenient;
  // The reader runs a second time for the records. That run is linear, and the first run found no fault.
  if (type === "jcamp") structure.records = readJcamp(String(request.source)).records;
  const out = writeStructure(structure, request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings([...first, ...numberedSkips(warnings), ...drawn.warnings], out.warnings) };
}
