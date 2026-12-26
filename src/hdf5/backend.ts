import { renderDataset } from "../dataset/render.ts";
import { RenderError } from "../errors.ts";
import { writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readHdf5 } from "./reader.ts";

/** Renders a numeric dataset or gives the header of an HDF5 or netCDF-4 file. */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const { source, type, format, settings } = request;
  if (!(source instanceof Uint8Array) || (type !== "hdf5" && type !== "netcdf4")) {
    throw new RenderError("E_INPUT", "HDF5 and netCDF-4 take bytes");
  }
  const { variables, version, warnings, attributes, dimensions } = readHdf5(source, settings.maxMemoryMb);
  if (format !== "json") return renderDataset(request, variables, warnings);
  if (Object.keys(request.options).length) throw new RenderError("E_INPUT", `${type} to json takes no options`);
  const header = writeStructure({
    schema: "dataset", version: 1, source: type, format: "HDF5 v" + version, dimensions, attributes,
    variables: variables.map(({ name, type, dimensions, shape, attributes }) => ({ name, type, dimensions, shape, attributes })),
  }, settings.maxMemoryMb);
  return { bytes: header.bytes, warnings: [...warnings, ...header.warnings] };
}
