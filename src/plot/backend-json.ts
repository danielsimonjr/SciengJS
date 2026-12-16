import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { plotInput } from "./backend-svg.ts";
import { plotToSvg } from "./plotter.ts";
import { readPlotFigure } from "./reader.ts";
import { plotStructure } from "./structure.ts";

/**
 * Renders plot, csv, tsv or touchstone to json: the plot schema of the structure output. The reader checks the figure. The
 * plotter then runs and its SVG is dropped, because the plotter finds the faults of the layout. So a figure that
 * rejects for svg rejects here with the same error. The option of plot is lenient only.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { source, lenient, warnings: first } = plotInput(request, ["lenient"]);
  const { figure, warnings } = readPlotFigure(source, { lenient });
  const drawn = plotToSvg(figure);
  const out = writeStructure(plotStructure(figure, request.type === "csv" || request.type === "tsv" || request.type === "touchstone" ? request.type : "plot"), request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings([...first, ...warnings, ...drawn.warnings], out.warnings) };
}
