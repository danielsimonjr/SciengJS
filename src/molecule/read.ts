/** The choice of the reader of a molecule input type. The module loads the three readers and no mesh code. */
import { RenderError } from "../errors.ts";
import type { WorkerJob } from "../worker/protocol.ts";
import { MOLECULE_TYPES, type Molecule, type MoleculeType } from "./model.ts";
import { readCif } from "./read-cif.ts";
import { readPdb } from "./read-pdb.ts";
import { readXyz } from "./read-xyz.ts";

/** The reader of each molecule input type. */
const READERS: Readonly<Record<MoleculeType, (source: string) => Molecule>> = { xyz: readXyz, pdb: readPdb, cif: readCif };

/** Whether the input type is a molecule input type. */
export function isMoleculeType(type: string): type is MoleculeType {
  return (MOLECULE_TYPES as readonly string[]).includes(type);
}

/** Reads a molecule source of the given type. A fault of the source rejects with E_INPUT and its line. */
export function readMolecule(type: MoleculeType, source: string): Molecule {
  return READERS[type](source);
}

/** Reads the molecule of a render request. A source that is not text rejects with E_INPUT. */
export function readMoleculeRequest(request: WorkerJob["request"]): Molecule {
  if (typeof request.source !== "string") throw new RenderError("E_INPUT", `${request.type} takes text, not bytes`);
  return readMolecule(request.type as MoleculeType, request.source);
}
