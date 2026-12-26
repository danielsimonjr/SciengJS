import { renderDataset } from "../dataset/render.ts";
import { RenderError } from "../errors.ts";
import { writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readNetcdf } from "./reader.ts";

/** Renders a classic netCDF header, plot or image in the worker. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  if (!(request.source instanceof Uint8Array)) throw new RenderError("E_INPUT", "netcdf takes bytes");
  const file = readNetcdf(request.source);
  if (request.format === "json") {
    if (Object.keys(request.options).length) throw new RenderError("E_INPUT", "netcdf to json takes no options");
    return writeStructure(file.header, request.settings.maxMemoryMb);
  }
  return renderDataset(request, file.variables, []);
}
