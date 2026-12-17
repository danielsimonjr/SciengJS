/** The link of the molecule readers to the backends of the mesh stage. */
import type { CadMesh } from "../mesh/read.ts";
import type { WorkerJob } from "../worker/protocol.ts";
import { moleculeBonds } from "./bonds.ts";
import { buildMoleculeMesh, readMoleculeOptions } from "./build.ts";
import type { MoleculeType } from "./model.ts";
import { isMoleculeType, readMoleculeRequest } from "./read.ts";

export { isMoleculeType };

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
