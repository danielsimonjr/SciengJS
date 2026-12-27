import { RenderError } from "../errors.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { writeGlb } from "./glb.ts";
import { buildCad } from "./cad-build.ts";
import { parseCadDocument, type CadDocument } from "./cad-document.ts";
import { LINEAR_UNITS, readCad, type CadFormat, type CadMesh, type LinearUnit, type MeshFile } from "./read.ts";
import { lasPoints } from "./las.ts";
import { read3mf } from "./read-3mf.ts";
import { readGlb } from "./read-glb.ts";
import { readPlyRequest } from "./backend-ply.ts";
import { readObj } from "./read-obj.ts";
import { readStl } from "./read-stl.ts";
import { isMoleculeType, moleculeMeshes } from "../molecule/render.ts";
import { readUsdRequest, USD_SOURCE_TYPES } from "./read-usd.ts";

/** The default linear unit of the STEP and IGES readers. */
const DEFAULT_LINEAR_UNIT: LinearUnit = "millimeter";

/**
 * The number of copies of the geometry that a glb render holds at its peak: the typed arrays of the
 * reader result, the arrays of the writer, the BIN chunk, and the output file.
 */
export const GLB_COPIES = 4;

/** The largest glb file: the header holds the file length as a 32-bit unsigned integer. */
const MAX_GLB_BYTES = 0xffffffff;

/** The bytes of one copy of the geometry: positions, normals, colours and indices, four bytes per value. */
function geometryBytes(meshes: CadMesh[]): number {
  return meshes.reduce((n, m) => n + 4 * (m.positions.length + (m.colors?.length ?? 0) + (m.normals?.length ?? 0) + m.indices.length), 0);
}

/** Estimates the peak memory of the glb output of the meshes, in bytes, with all copies. */
export function estimateGlbBytes(meshes: CadMesh[]): number {
  return geometryBytes(meshes) * GLB_COPIES;
}

/** Rejects with E_LIMIT when the glb output of the meshes needs more than maxMemoryMb, or more than a glb file can hold. */
export function checkGlbLimit(meshes: CadMesh[], maxMemoryMb: number): void {
  const limitBytes = maxMemoryMb * 1048576;
  const needed = estimateGlbBytes(meshes);
  if (needed > limitBytes) {
    throw new RenderError("E_LIMIT", "the glb output needs " + needed + " bytes; the limit is " + limitBytes + " bytes", { limit: "maxMemoryMb" });
  }
  const single = geometryBytes(meshes);
  if (single > MAX_GLB_BYTES) {
    throw new RenderError("E_LIMIT", "the glb geometry has " + single + " bytes; a glb file holds at most " + MAX_GLB_BYTES + " bytes", { limit: "unregistered" });
  }
}

/** The input formats of this backend that go through occt-import-js. */
const FORMATS: readonly CadFormat[] = ["step", "iges", "brep"];

/** The readers of the mesh file inputs. Each reader takes the bytes and the triangle limit. */
const FILE_READERS: Readonly<Record<string, (bytes: Uint8Array, maxFacets: number, warnings: string[]) => CadMesh[]>> = { stl: readStl, glb: readGlb };

/** Reads an OBJ file, which is text, or a 3MF file, which is bytes. A source of the other kind rejects with E_INPUT. */
function readWarningFile(type: "obj" | "3mf", source: string | Uint8Array, maxFacets: number): MeshFile {
  if (type === "obj") {
    if (typeof source !== "string") throw new RenderError("E_INPUT", "obj takes text, not bytes");
    return readObj(source, maxFacets);
  }
  if (!(source instanceof Uint8Array)) throw new RenderError("E_INPUT", "3mf takes bytes, not text");
  return read3mf(source, maxFacets);
}

/**
 * Checks the options of a glb render. STEP and IGES take linearUnit. BREP takes no option.
 * An unknown key or an unknown unit rejects with E_INPUT.
 */
export function readMeshOptions(format: CadFormat, options: Record<string, unknown>): { linearUnit: LinearUnit } {
  for (const key of Object.keys(options)) {
    if (format === "brep" || key !== "linearUnit") {
      throw new RenderError("E_INPUT", `${format} to glb takes no option ${key}`);
    }
  }
  const unit = options.linearUnit ?? DEFAULT_LINEAR_UNIT;
  if (!(LINEAR_UNITS as readonly unknown[]).includes(unit)) {
    throw new RenderError("E_INPUT", `option linearUnit must be ${LINEAR_UNITS.slice(0, -1).join(", ")} or ${LINEAR_UNITS[LINEAR_UNITS.length - 1]}`);
  }
  return { linearUnit: unit as LinearUnit };
}

/** The readers of a mesh render. A test gives a fake reader. */
export interface GlbDeps {
  readCad: typeof readCad;
  buildCad: typeof buildCad;
}

const DEFAULT_DEPS: GlbDeps = { readCad, buildCad };

/**
 * Reads the CAD document of a render request: JSON text, checked against the node and facet limits. A source that
 * is not text rejects with E_INPUT.
 */
export function readCadRequest(request: WorkerJob["request"]): CadDocument {
  if (typeof request.source !== "string") throw new RenderError("E_INPUT", "cad takes JSON text, not bytes");
  const { maxCadNodes, maxCadFacets } = request.settings;
  return parseCadDocument(request.source, { maxNodes: maxCadNodes, maxFacets: maxCadFacets }).document;
}

/**
 * Reads the meshes of a mesh render. A CAD document is JSON text, checked against the node and facet limits and
 * built through manifold-3d. A CAD render takes no option. STEP, IGES and BREP are bytes, read through occt-import-js.
 * An STL file and a glTF binary file are bytes, read by the readers of the engine against the facet limit. They take no
 * option. An OBJ file is text and a 3MF file is bytes. They take no option. A USD text file (`usda`) is text and
 * takes no option. A source with no triangles rejects with E_INPUT. An XYZ, PDB or CIF source is text, read and built
 * by the molecule code. The warnings of the reader of an STL, OBJ, 3MF, USD, XYZ, PDB or CIF source go into `warnings`, in
 * the order of the reader. Each output of the source gives them.
 */
export async function readMeshes(request: WorkerJob["request"], deps: Partial<GlbDeps> = {}, warnings: string[] = []): Promise<CadMesh[]> {
  const d = { ...DEFAULT_DEPS, ...deps };
  let meshes: CadMesh[];
  if (request.type === "cad") {
    for (const key of Object.keys(request.options)) throw new RenderError("E_INPUT", `cad takes no option ${key}`);
    meshes = [(await d.buildCad(readCadRequest(request), request.settings.maxCadFacets)).mesh];
  } else if (request.type === "ply") {
    const file = readPlyRequest(request);
    warnings.push(...file.warnings);
    meshes = [file.mesh];
  } else if (request.type === "las") {
    meshes = [lasPoints(request.source, request.options, request.settings.maxMemoryMb, warnings)];
  } else if (USD_SOURCE_TYPES.includes(request.type)) {
    meshes = readUsdRequest(request, warnings);
  } else if (Object.hasOwn(FILE_READERS, request.type)) {
    if (!(request.source instanceof Uint8Array)) {
      throw new RenderError("E_INPUT", `${request.type} takes bytes, not text`);
    }
    for (const key of Object.keys(request.options)) throw new RenderError("E_INPUT", `${request.type} takes no option ${key}`);
    meshes = FILE_READERS[request.type]!(request.source, request.settings.maxCadFacets, warnings);
  } else if (isMoleculeType(request.type)) {
    const built = moleculeMeshes(request);
    warnings.push(...built.warnings);
    meshes = built.meshes;
  } else if (request.type === "obj" || request.type === "3mf") {
    const option = Object.keys(request.options)[0];
    if (option !== undefined) throw new RenderError("E_INPUT", `${request.type} takes no option ${option}`);
    const file = readWarningFile(request.type, request.source, request.settings.maxCadFacets);
    warnings.push(...file.warnings);
    meshes = file.meshes;
  } else {
    const format = request.type as CadFormat;
    if (!FORMATS.includes(format)) {
      throw new RenderError("E_INPUT", `${request.type} is not a mesh input`);
    }
    if (!(request.source instanceof Uint8Array)) {
      throw new RenderError("E_INPUT", `${format} takes bytes, not text`);
    }
    const { linearUnit } = readMeshOptions(format, request.options);
    meshes = await d.readCad(format, request.source, linearUnit);
  }
  const triangles = meshes.reduce((n, m) => n + m.indices.length / 3, 0);
  if (triangles === 0 && !meshes.some(m => m.points)) {
    throw new RenderError("E_INPUT", `the ${request.type} source holds no triangles`);
  }
  return meshes;
}

/**
 * Renders a CAD document, a STEP, IGES or BREP file, or an STL file, to glTF binary. The worker calls this function.
 * An output over maxMemoryMb rejects with E_LIMIT before the writer starts. A value that is not finite rejects with
 * E_INPUT, and the message names the requested output format: the html and png pages embed the glb.
 */
export async function render(request: WorkerJob["request"], deps: Partial<GlbDeps> = {}): Promise<BackendOutput> {
  const warnings: string[] = [];
  const meshes = await readMeshes(request, deps, warnings);
  checkGlbLimit(meshes, request.settings.maxMemoryMb);
  return { bytes: writeGlb(meshes, request.format), ...(warnings.length === 0 ? {} : { warnings }) };
}
