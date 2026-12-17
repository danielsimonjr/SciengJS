import { RenderError } from "../errors.ts";
import { STRUCTURE_VERSION, type MoleculeAtomEntry, type MoleculeStructure } from "../structure/types.ts";
import { joinWarnings, writeStructure } from "../structure/write.ts";
import type { BackendOutput, WorkerJob } from "../worker/protocol.ts";
import { moleculeBonds } from "./bonds.ts";
import type { Molecule } from "./model.ts";
import { readMoleculeRequest } from "./read.ts";

/**
 * The molecule schema of one molecule: each atom of the source, the bonds and the counts. The explicit bonds of the
 * source are first in the bond list, and each other bond is computed from the distance of its two atoms. The cell is
 * that of a CIF file. The output shares no list with the molecule.
 */
export function moleculeStructure(molecule: Molecule): MoleculeStructure {
  const bonds = moleculeBonds(molecule);
  const elements: Record<string, number> = {};
  const atoms = molecule.atoms.map((atom): MoleculeAtomEntry => {
    elements[atom.element] = (elements[atom.element] ?? 0) + 1;
    return {
      element: atom.element,
      position: [atom.x, atom.y, atom.z],
      ...(atom.label === undefined ? {} : { label: atom.label }),
      ...(atom.residue === undefined ? {} : { residue: atom.residue }),
    };
  });
  const cell = molecule.cell;
  return {
    schema: "molecule",
    version: STRUCTURE_VERSION,
    source: molecule.type,
    ...(molecule.title === undefined ? {} : { title: molecule.title }),
    atoms,
    bonds: bonds.bonds.map(([a, b]): [number, number] => [a, b]),
    ...(cell === undefined ? {} : { cell: { a: cell.a, b: cell.b, c: cell.c, alpha: cell.alpha, beta: cell.beta, gamma: cell.gamma, vectors: cell.vectors.map((vector) => [...vector]) as typeof cell.vectors } }),
    counts: { atoms: atoms.length, bonds: bonds.bonds.length, explicitBonds: bonds.explicit, elements },
  };
}

/**
 * Renders an XYZ, PDB or CIF source to json: the molecule schema of the structure output. The output holds each atom
 * of the source and builds no mesh. The backend takes no options. The warnings are those of the reader. The worker
 * calls this function for the xyz:json, pdb:json and cif:json pairs.
 */
export async function render(request: WorkerJob["request"]): Promise<BackendOutput> {
  const names = Object.keys(request.options);
  if (names.length > 0) {
    throw new RenderError("E_INPUT", `${request.type} to json takes no options; got ${names.join(", ")}`);
  }
  const molecule = readMoleculeRequest(request);
  const out = writeStructure(moleculeStructure(molecule), request.settings.maxMemoryMb);
  return { bytes: out.bytes, warnings: joinWarnings(molecule.warnings, out.warnings) };
}
