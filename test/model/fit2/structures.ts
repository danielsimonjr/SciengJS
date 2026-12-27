import { Molecule } from "openchemlib";
import { readBpmn } from "../../../src/bpmn/model.ts";
import { checkSdfRecord, readSdf } from "../../../src/chem/sdf.ts";
import { checkMolfile, checkSmiles } from "../../../src/chem/source.ts";
import { readCmmn } from "../../../src/cmmn/model.ts";
import { readDmn } from "../../../src/dmn/model.ts";
import { readDxf } from "../../../src/dxf/reader.ts";
import { readMapSource } from "../../../src/geojson/source.ts";
import { dotToGraph } from "../../../src/graph/dot.ts";
import { parseClassDiagram } from "../../../src/mermaid/class.ts";
import { prepare } from "../../../src/mermaid/common.ts";
import { parseSequenceDiagram } from "../../../src/mermaid/sequence.ts";
import { parseStateDiagram } from "../../../src/mermaid/state.ts";
import { parseCadDocument } from "../../../src/mesh/cad-document.ts";
import { parseModelica } from "../../../src/modelica/parse.ts";
import { readMolecule } from "../../../src/molecule/read.ts";
import { readGexf } from "../../../src/network/gexf.ts";
import { readGraphml } from "../../../src/network/graphml.ts";
import { readNewick } from "../../../src/newick/reader.ts";
import { readScxml } from "../../../src/scxml/model.ts";
import { parseSysml } from "../../../src/sysml/parse.ts";

const decoder = new TextDecoder("utf-8", { fatal: true });
const text = (bytes: Uint8Array) => decoder.decode(bytes);

// The toolkit exposes the molecule through accessors. Its private caches are not model fields.
function chemistry(mol: Molecule) {
  mol.ensureHelperArrays(Molecule.cHelperParities);
  return {
    name: mol.getName(),
    atoms: Array.from({ length: mol.getAllAtoms() }, (_, i) => ({
      element: mol.getAtomLabel(i), charge: mol.getAtomCharge(i), mass: mol.getAtomMass(i),
      radical: mol.getAtomRadical(i), parity: mol.getAtomParity(i), map: mol.getAtomMapNo(i),
      x: mol.getAtomX(i), y: mol.getAtomY(i), z: mol.getAtomZ(i),
    })),
    bonds: Array.from({ length: mol.getAllBonds() }, (_, i) => ({
      from: mol.getBondAtom(0, i), to: mol.getBondAtom(1, i), order: mol.getBondOrder(i),
      type: mol.getBondType(i), parity: mol.getBondParity(i),
    })),
  };
}

function mermaid(bytes: Uint8Array) {
  const src = prepare(text(bytes), {});
  const model = src.kind === "class" ? parseClassDiagram(src)
    : src.kind === "state" ? parseStateDiagram(src) : parseSequenceDiagram(src);
  return { kind: src.kind, model, warnings: src.warnings };
}

export const structures: Record<string, (bytes: Uint8Array) => unknown | Promise<unknown>> = {
  dot: bytes => dotToGraph(text(bytes)),
  mermaid,
  smiles: bytes => chemistry(Molecule.fromSmiles(checkSmiles(text(bytes)).text)),
  mol: bytes => chemistry(Molecule.fromMolfile(checkMolfile(text(bytes)).text)),
  sdf: bytes => readSdf(text(bytes)).map(record => {
    const molecule = chemistry(Molecule.fromMolfile(checkSdfRecord(record).text));
    const { molfile, ...fields } = record;
    return { ...fields, molecule };
  }),
  sysml: bytes => parseSysml(text(bytes), false),
  bpmn: bytes => readBpmn(text(bytes)),
  scxml: bytes => readScxml(text(bytes)),
  cmmn: bytes => readCmmn(text(bytes)),
  modelica: bytes => parseModelica(text(bytes)),
  newick: bytes => readNewick(text(bytes)),
  dmn: bytes => readDmn(text(bytes)),
  graphml: bytes => readGraphml(text(bytes)),
  gexf: bytes => readGexf(text(bytes)),
  geojson: bytes => readMapSource("geojson", text(bytes)),
  wkt: bytes => readMapSource("wkt", text(bytes)),
  gpx: bytes => readMapSource("gpx", text(bytes)),
  dxf: bytes => readDxf(text(bytes)),
  cad: bytes => parseCadDocument(text(bytes), { maxNodes: 10000, maxFacets: 2000000 }),
  xyz: bytes => readMolecule("xyz", text(bytes)),
  pdb: bytes => readMolecule("pdb", text(bytes)),
  cif: bytes => readMolecule("cif", text(bytes)),
};

// Only source locations count. BPMN coordinates and map points belong to the diagram or map.
export const positions: string[] = [
  "mermaid", "sdf", "sysml", "scxml", "cmmn", "modelica", "graphml", "gexf", "dxf",
];
