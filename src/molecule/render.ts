/** The link of the molecule readers to the backends of the mesh stage. */
import { RenderError } from "../errors.ts";
import type { CadMesh } from "../mesh/read.ts";
import type { WorkerJob } from "../worker/protocol.ts";
import { moleculeBonds } from "./bonds.ts";
import { buildMoleculeMesh, readMoleculeOptions } from "./build.ts";
import { readMolecule } from "./index.ts";
import { MOLECULE_TYPES, type Molecule, type MoleculeType } from "./model.ts";

/** Whether the input type is a molecule input type. */
export function isMoleculeType(type: string): type is MoleculeType {
  return (MOLECULE_TYPES as readonly string[]).includes(type);
}

/** Reads the molecule of a render request. A source that is not text rejects with E_INPUT. */
export function readMoleculeRequest(request: WorkerJob["request"]): Molecule {
  if (typeof request.source !== "string") throw new RenderError("E_INPUT", `${request.type} takes text, not bytes`);
  return readMolecule(request.type as MoleculeType, request.source);
}

/**
 * Reads the molecule of a render request and builds its mesh. The options are checked before the source is read. The
 * style `spacefill` draws no bond, so it runs no bond search. The warnings are those of the reader, then those of the builder.
 */
export function moleculeMeshes(request: WorkerJob["request"]): { meshes: CadMesh[]; warnings: string[] } {
  const options = readMoleculeOptions(request.type as MoleculeType, request.options);
  const molecule = readMoleculeRequest(request);
  const bonds = options.style === "spacefill" ? [] : moleculeBonds(molecule).bonds;
  const built = buildMoleculeMesh(molecule, bonds, options, request.settings.maxCadFacets);
  return { meshes: [built.mesh], warnings: [...molecule.warnings, ...built.warnings] };
}
