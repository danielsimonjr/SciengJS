import { RenderError } from "../errors.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { readPly, type PlyFile } from "./read-ply.ts";

/** Reads a PLY request after the output stage has read its own options. */
export function readPlyRequest(request: WorkerJob["request"]): PlyFile {
  if (!(request.source instanceof Uint8Array)) throw new RenderError("E_INPUT", "ply takes bytes");
  for (const key of Object.keys(request.options)) throw new RenderError("E_INPUT", `ply takes no option ${key}`);
  const { maxCadFacets, maxMemoryMb } = request.settings;
  const file = readPly(request.source, maxCadFacets, maxMemoryMb);
  if (file.mesh.points && !["json", "glb", "html", "png", "webp", "jpeg"].includes(request.format)) {
    throw new RenderError("E_UNSUPPORTED", `a PLY point cloud cannot go to ${request.format}`);
  }
  return file;
}

/** Gives the count of each element in the file and the number of triangles after the split of each face. */
export function render(request: WorkerJob["request"]): BackendOutput {
  const { mesh, elements, warnings } = readPlyRequest(request);
  return { bytes: new TextEncoder().encode(JSON.stringify({ elements, triangles: mesh.indices.length / 3 })), warnings };
}
