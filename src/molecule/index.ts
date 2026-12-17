/** The molecule readers and the mesh builder: XYZ, PDB and CIF sources as spheres and cylinders of the mesh stage. */
import type { Molecule, MoleculeType } from "./model.ts";
import { readCif } from "./read-cif.ts";
import { readPdb } from "./read-pdb.ts";
import { readXyz } from "./read-xyz.ts";

export { ELEMENT_COUNT, elementData, isKnownElement, normalizeSymbol, symbolOfNumber } from "./elements.ts";
export type { ElementData } from "./elements.ts";
export { MAX_ATOMS, MAX_COORDINATE, MAX_LINE_CHARS, MAX_TEXT_CHARS, MOLECULE_TYPES } from "./model.ts";
export type { Molecule, MoleculeAtom, MoleculeCell, MoleculeType } from "./model.ts";
export { readXyz } from "./read-xyz.ts";
export { readPdb } from "./read-pdb.ts";
export { cifTokens, parseCifNumber, readCif } from "./read-cif.ts";
export type { CifToken } from "./read-cif.ts";
export { cellVectors, fractionalToCartesian } from "./cell.ts";
export type { CellVectors } from "./cell.ts";
export { findBonds, moleculeBonds } from "./bonds.ts";
export type { BondSearch, MoleculeBonds } from "./bonds.ts";
export { unitCylinder, unitSphere, DETAIL_LEVELS } from "./shapes.ts";
export { buildMoleculeMesh, chooseDetail, readMoleculeOptions, MOLECULE_STYLES } from "./build.ts";
export type { MoleculeMesh, MoleculeOptions, MoleculeStyle } from "./build.ts";

/** The reader of each molecule input type. */
const READERS: Readonly<Record<MoleculeType, (source: string) => Molecule>> = { xyz: readXyz, pdb: readPdb, cif: readCif };

/** Reads a molecule source of the given type. A fault of the source rejects with E_INPUT and its line. */
export function readMolecule(type: MoleculeType, source: string): Molecule {
  return READERS[type](source);
}
