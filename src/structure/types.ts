import type { LeanOutline } from "../lean/index.ts";
import type { YamlValue } from "../yaml/index.ts";

/** The imports and named declarations of a Lean 4 file. */
export interface LeanStructure extends LeanOutline {
  schema: "lean";
  version: 1;
  source: "lean";
}

/** The primary Markdown, manifest and file sizes of an MDZ archive. */
export interface MdzStructure {
  schema: "mdz";
  version: 1;
  source: "mdz";
  manifest: Record<string, unknown>;
  entryPoint: string;
  markdown: string;
  files: { name: string; bytes: number }[];
}

/** The data tree of one YAML document. */
export interface YamlStructure {
  schema: "yaml";
  version: 1;
  source: "yaml";
  value: YamlValue;
}

/**
 * The types of the JSON output. PLY gives a summary. Each other output has a schema field.
 * The package ships the same schemas as JSON Schema files in `schemas/`. A field that the source does not give is
 * absent. A reader must ignore a field that it does not know: a new optional field does not change the version.
 */

/** The version of each tagged structure. A removed field, a renamed field or a changed meaning raises it. */
export const STRUCTURE_VERSION = 1;

/** One node of a graph. */
export interface GraphNode {
  /** The name of the node. An edge and a group name a node with it. */
  id: string;
  label?: string;
  /** The kind of the node, for example `part def` of a SysML source or `start` of a state diagram. */
  kind?: string;
  /** The text rows of a class or of a definition. */
  members?: string[];
  /** The attributes of the source that have no field of their own. */
  attributes?: Record<string, string>;
  /** The one-based source line. */
  line?: number;
}

/** One edge of a graph. `from` and `to` are node ids. */
export interface GraphEdge {
  from: string;
  to: string;
  label?: string;
  /** The kind of the edge, for example the relation token of a class diagram or `satisfy` of a SysML source. */
  kind?: string;
  fromPort?: string;
  toPort?: string;
  /** The text at the start of the edge, for example a cardinality. */
  fromLabel?: string;
  /** The text at the end of the edge, for example a cardinality or a multiplicity. */
  toLabel?: string;
  attributes?: Record<string, string>;
  line?: number;
}

/** One group of a graph: a DOT subgraph, the root of a SysML ibd view, or a node of a GraphML or GEXF file that holds nodes. */
export interface GraphGroup {
  id: string;
  label?: string;
  /** The id of the group that holds this group. */
  parent?: string;
  /** The ids of the nodes of the group. The list includes the nodes of each group inside it. */
  nodes: string[];
  attributes?: Record<string, string>;
}

/** The `graph` schema: the output of dot, of a Mermaid class or state diagram, of sysml, of graphml, of gexf, of scxml, of cmmn and of modelica. */
export interface GraphStructure {
  schema: "graph";
  /** The node label selector of a GraphML or GEXF request. */
  label?: string;
  /** The explicit lenient option. An omitted option gives no field. */
  lenient?: boolean;
  version: typeof STRUCTURE_VERSION;
  source: "dot" | "mermaid" | "sysml" | "graphml" | "gexf" | "scxml" | "cmmn" | "modelica";
  /** The name of the graph, when the source gives one. */
  name?: string;
  /** `class` or `state` for a Mermaid source, and the view for a SysML source and for a Modelica source. */
  diagram?: string;
  /** The part def of a SysML ibd view: the value of the option `root`. Each other output has no `root`. */
  root?: string;
  /** The rank direction of a Mermaid source. */
  direction?: "TB" | "BT" | "LR" | "RL";
  directed: boolean;
  nodes: GraphNode[];
  edges: GraphEdge[];
  groups: GraphGroup[];
}

/** One actor of a sequence diagram. */
export interface SequenceActor {
  id: string;
  label: string;
  line: number;
}

/** One message of a sequence diagram. `from` and `to` are actor ids. */
export interface SequenceMessage {
  from: string;
  to: string;
  text: string;
  /** The arrow of the source, for example `->>`. */
  token: string;
  dashed: boolean;
  arrowhead: boolean;
  line: number;
  /** The blocks around the message, the outer block first. A message outside each block has no list. */
  blocks?: { type: "loop" | "alt" | "par"; label: string }[];
}

/** One note of a sequence diagram. */
export interface SequenceNote {
  position: "left" | "right" | "over";
  /** The ids of the actors of the note. */
  actors: string[];
  text: string;
  line: number;
}

/** The `sequence` schema: the output of a Mermaid sequence diagram. The messages are in the order of the source. */
export interface SequenceStructure {
  schema: "sequence";
  /** The explicit lenient option. An omitted option gives no field. */
  lenient?: boolean;
  version: typeof STRUCTURE_VERSION;
  source: "mermaid";
  actors: SequenceActor[];
  messages: SequenceMessage[];
  notes: SequenceNote[];
}

/** One trace of a figure. */
export interface PlotTrace {
  type: "scatter";
  name?: string;
  mode?: string;
  /** The number of the points of the trace. */
  points: number;
  /** The id of the horizontal axis, for example `x` or `x2`. */
  xaxis: string;
  /** The id of the vertical axis, for example `y` or `y2`. */
  yaxis: string;
}

/** One axis of a figure. The title and the range are present only when the source gives them. */
export interface PlotAxis {
  id: string;
  type: "linear" | "log" | "date";
  title?: string;
  range?: [number, number];
}

/** One labelled data record of a JCAMP-DX file: the label as the file writes it, the value and the line. */
export interface PlotRecord {
  label: string;
  value: string;
  line: number;
}

/** The `plot` schema: the output of plot, csv, tsv, touchstone and jcamp. */
export interface PlotStructure {
  schema: "plot";
  /** The column selectors and trace options of CSV and TSV. */
  x?: string;
  y?: string;
  header?: boolean;
  type?: "line" | "scatter" | "bar";
  /** The port count, quantity and parameters of a Touchstone request. */
  ports?: number;
  view?: "db" | "phase" | "vswr";
  params?: string;
  /** The explicit lenient option. An omitted option gives no field. */
  lenient?: boolean;
  version: typeof STRUCTURE_VERSION;
  source: "plot" | "csv" | "tsv" | "touchstone" | "jcamp";
  title?: string;
  traces: PlotTrace[];
  /** Each axis that a trace uses, then each other axis of the layout. */
  axes: PlotAxis[];
  /** The labelled data records of a `jcamp` source, in the file order. Absent for each other source. */
  records?: PlotRecord[];
}

/**
 * One node of the CSG tree. It keeps the scalar fields and the vector fields of the source under their names. `children`
 * holds the positions of its children in the node list. `points` and `faces` are counts.
 */
export interface SolidNode {
  type: string;
  name?: string;
  children?: number[];
  [field: string]: unknown;
}

/** The `solid` schema: the output of cad. The node list is flat, the parent before its children, and the root is first. */
export interface SolidStructure {
  schema: "solid";
  version: typeof STRUCTURE_VERSION;
  source: "cad";
  nodes: SolidNode[];
  /** The corners of the bounding box of the built solid, in millimeters. */
  bounds: { min: number[]; max: number[] };
  /** The volume of the built solid, in cubic millimeters. */
  volume: number;
  /** The surface area of the built solid, in square millimeters. */
  area: number;
}

/** One node of a tree. `children` holds the positions of its children in the node list. A node with no `children` is a leaf. */
export interface TreeNode {
  name?: string;
  /** The branch length of the source. The number can be negative. */
  length?: number;
  /** The support value of an internal node. */
  support?: number;
  children?: number[];
}

/** The `tree` schema: the output of newick. The node list is flat, the parent before its children, and the root is first. */
export interface TreeStructure {
  schema: "tree";
  version: typeof STRUCTURE_VERSION;
  source: "newick";
  nodes: TreeNode[];
}

/** One data field of a record. */
export interface RecordField {
  /** The name of the field. */
  name: string;
  /** The value of the field. The lines of a value are joined with a line feed. */
  value: string;
  /** The one-based source line of the header line of the field. */
  line: number;
}

/** One record of an SD file. */
export interface StructureRecord {
  /** The number of the record in the file, from 1. */
  number: number;
  /** The one-based source line of the first line of the record. */
  line: number;
  /** The first line of the Molfile of the record. */
  name?: string;
  /** The number of atoms of the Molfile. */
  atoms: number;
  /** The number of bonds of the Molfile. */
  bonds: number;
  /** The data fields, in the order of the record. */
  fields: RecordField[];
}

/** The `records` schema: the output of sdf. The records are in the order of the file. */
export interface RecordsStructure {
  schema: "records";
  version: typeof STRUCTURE_VERSION;
  source: "sdf";
  records: StructureRecord[];
}

/** One scope of a dump. `parent` is the position of the scope around it in the scope list. */
export interface WaveformScope {
  name: string;
  /** The kind of the scope, for example `module`. */
  kind: string;
  parent?: number;
  line: number;
}

/** One variable of a dump. `scope` is the position of its scope in the scope list. */
export interface WaveformVariable {
  name: string;
  /** The type of the variable, for example `wire`. */
  type: string;
  /** The number of the bits. */
  size: number;
  /** The identifier code of the dump. Two variables can share one code. */
  code: string;
  /** The bit select or the part select, for example `[7:0]`. */
  range?: string;
  scope?: number;
  /** The names of the scopes and the name, with a `.` between them. */
  path: string;
  line: number;
}

/** One selected signal of a dump, sampled in the window. */
export interface WaveformSignal {
  /** The name of the row of the diagram. */
  name: string;
  path: string;
  size: number;
  /** One character for each cell: `0`, `1`, `x`, `z`, `=` for a new value of a vector, and `.` for no change. */
  wave: string;
  /** The hex text of each `=` cell, in sequence. A signal of 1 bit has no list. */
  data?: string[];
}

/** The `waveform` schema: the output of vcd. Each time is a count of timescale units. */
export interface WaveformStructure {
  schema: "waveform";
  version: typeof STRUCTURE_VERSION;
  source: "vcd";
  /** The time unit of the dump, when the dump gives one. */
  timescale?: { value: number; unit: string };
  /** The first time mark of the dump. */
  start: number;
  /** The last time mark of the dump. */
  end: number;
  /** The scopes, the parent before its children. */
  scopes: WaveformScope[];
  variables: WaveformVariable[];
  /** The window of the sample: the times from `from` up to, but not including, `to`, with one cell for each `step`. */
  window: { from: number; to: number; step: number };
  /** The items of the option `signals`, in the order of the option, with no white space at their ends. Absent with no option. */
  selection?: string[];
  signals: WaveformSignal[];
}

/** One card of a FITS header. A comment card has no value. */
export interface FitsCardStructure {
  keyword: string;
  value?: string | number | boolean;
  comment?: string;
}

/** One header and data unit of a FITS file. */
export interface FitsUnitStructure {
  /** The position of the unit. The primary unit has the index 0. */
  index: number;
  kind: "image" | "table" | "bintable" | "groups" | "other";
  /** The value of EXTNAME, when the header has it as a string. */
  name?: string;
  bitpix: number;
  /** The axis lengths: NAXIS1 is first. */
  axes: number[];
  /** The byte count of the data, with no padding. */
  dataBytes: number;
  /** The columns of a table unit, in the order of the file: the values of TTYPEn, TFORMn and TUNITn. */
  columns?: { name?: string; format: string; unit?: string }[];
  cards: FitsCardStructure[];
}

/** The `fits` schema: the output of fits. The list holds the units in the order of the file. */
export interface FitsStructure {
  schema: "fits";
  version: typeof STRUCTURE_VERSION;
  source: "fits";
  units: FitsUnitStructure[];
}

/** One entry of a global attribute of a CDF file. A list item is a string for a 64-bit whole number and for a number that is not finite. */
export interface CdfEntryStructure {
  entry: number;
  /** The name of the data type, for example `CDF_REAL4`. */
  type: string;
  value: string | Array<number | string>;
}

/** One global attribute of a CDF file. */
export interface CdfAttributeStructure {
  name: string;
  entries: CdfEntryStructure[];
}

/** One variable of a CDF file, with the entries of the variable attributes. The output holds no value of the variable. */
export interface CdfVariableStructure {
  name: string;
  kind: "r" | "z";
  number: number;
  /** The name of the data type, for example `CDF_REAL4`. */
  type: string;
  elements: number;
  dims: number[];
  dimVarys: boolean[];
  /** The last record plus 1. */
  records: number;
  recordVariance: boolean;
  compression: "none" | "rle" | "huffman" | "adaptive-huffman" | "gzip" | "zstd" | "unknown";
  sparse: boolean;
  attributes: Array<{ name: string; type: string; value: string | Array<number | string> }>;
}

/** The `cdf` schema: the output of cdf. The list holds each rVariable, then each zVariable, in the order of the file. */
export interface CdfStructure {
  schema: "cdf";
  version: typeof STRUCTURE_VERSION;
  source: "cdf";
  format: { version: number; release: number; increment: number };
  encoding: "big-endian" | "little-endian";
  majority: "row" | "column";
  attributes: CdfAttributeStructure[];
  variables: CdfVariableStructure[];
}

/** The `map` schema: the output of geojson, of wkt and of gpx. The output holds the bounds and the counts of the source, and no coordinate. */
export interface MapStructure {
  schema: "map";
  version: typeof STRUCTURE_VERSION;
  source: "geojson" | "wkt" | "gpx";
  /** The value of the option `projection`, or its default. */
  projection: "equirectangular" | "mercator";
  /** The smallest and the largest longitude and latitude of the source, in degrees. A source with no position has none. */
  bounds?: { west: number; south: number; east: number; north: number };
  /** The number of the features. A source that is one geometry counts as one feature. */
  features: number;
  /** The number of the positions of the source. */
  positions: number;
  /** The number of the geometry objects of each type of RFC 7946. */
  geometries: Record<"Point" | "MultiPoint" | "LineString" | "MultiLineString" | "Polygon" | "MultiPolygon" | "GeometryCollection", number>;
}

/** One structure output. */
export type Structure = LeanStructure | YamlStructure | MdzStructure | GraphStructure | SequenceStructure | PlotStructure | SolidStructure | TreeStructure | RecordsStructure | WaveformStructure | FitsStructure | CdfStructure | LasStructure | DicomStructure | DatasetStructure | MapStructure | DecisionStructure | MoleculeStructure | DrawingStructure;

/** One node of the requirements graph of a DMN file. */
export interface DecisionNode {
  /** The id of the file. */
  id?: string;
  /** The name of the file, or its id, or the empty text. */
  name: string;
  /** The local name of the element of the node. */
  kind: "decision" | "inputData" | "businessKnowledgeModel" | "knowledgeSource";
}

/** One requirement of a DMN file. `source` and `target` are positions in the node list, from 0. */
export interface DecisionEdge {
  /** The node that is necessary. */
  source: number;
  /** The node that holds the requirement. */
  target: number;
  kind: "information" | "knowledge" | "authority";
}

/** One input column of a decision table. A text that the file does not give is absent. */
export interface DecisionInput {
  label?: string;
  /** The text of the input expression. The engine never evaluates it. */
  expression?: string;
  typeRef?: string;
}

/** One output column of a decision table. A text that the file does not give is absent. */
export interface DecisionOutput {
  label?: string;
  name?: string;
  typeRef?: string;
}

/** One rule of a decision table. Each entry is the text of the file: the engine never evaluates it. */
export interface DecisionRule {
  inputs: string[];
  outputs: string[];
  annotations: string[];
}

/** The decision table of one decision. */
export interface DecisionTable {
  /** The position of the decision in the node list, from 0. */
  node: number;
  hitPolicy: "UNIQUE" | "ANY" | "PRIORITY" | "FIRST" | "RULE ORDER" | "OUTPUT ORDER" | "COLLECT";
  /** The aggregation of a COLLECT table. */
  aggregation?: "SUM" | "COUNT" | "MIN" | "MAX";
  inputs: DecisionInput[];
  outputs: DecisionOutput[];
  /** The name of each annotation column. A column with no name has the empty text. */
  annotations: string[];
  rules: DecisionRule[];
}

/** The `decision` schema: the output of dmn. The lists are in the order of the file. */
export interface DecisionStructure {
  schema: "decision";
  version: typeof STRUCTURE_VERSION;
  source: "dmn";
  /** The name of the definitions, when the file gives one. */
  name?: string;
  /** The value of the option `decision`: the `id` of the one decision whose table the output holds. Absent with no option. */
  decision?: string;
  nodes: DecisionNode[];
  edges: DecisionEdge[];
  /** One entry for each decision that has a decision table. */
  tables: DecisionTable[];
}

/** One atom of a molecule. The position is the x, y and z values in angstrom. */
export interface MoleculeAtomEntry {
  /** The symbol of the element, for example `Cl`. */
  element: string;
  position: [number, number, number];
  /** The atom name of a PDB file or the label of a CIF file. */
  label?: string;
  /** The residue name of a PDB file. */
  residue?: string;
}

/** The unit cell of a crystal. The lengths are in angstrom and the angles in degrees. */
export interface MoleculeCellEntry {
  a: number;
  b: number;
  c: number;
  alpha: number;
  beta: number;
  gamma: number;
  /** The three cell vectors in angstrom. */
  vectors: [[number, number, number], [number, number, number], [number, number, number]];
}

/** The `molecule` schema: the output of xyz, pdb and cif. */
export interface MoleculeStructure {
  schema: "molecule";
  version: typeof STRUCTURE_VERSION;
  source: "xyz" | "pdb" | "cif";
  /** The title of the source, when the source gives one. */
  title?: string;
  /** The atoms, in the order of the source. */
  atoms: MoleculeAtomEntry[];
  /** The bonds as pairs of positions in `atoms`, counted from 0, the smaller position first. The explicit bonds of the source are first. */
  bonds: [number, number][];
  /** The unit cell of a CIF file. */
  cell?: MoleculeCellEntry;
  /** The counts: the atoms, the bonds, the explicit bonds at the start of `bonds`, and the atoms of each element. */
  counts: { atoms: number; bonds: number; explicitBonds: number; elements: Record<string, number> };
}

/** One layer of a drawing. `entities` is the number of the entities of the section ENTITIES on the layer. */
export interface DrawingLayer {
  name: string;
  /** The colour index of the layer. */
  colour: number;
  on: boolean;
  frozen: boolean;
  entities: number;
}

/** A box: its least corner and its greatest corner, each as x and y. */
export interface DrawingBox {
  min: [number, number];
  max: [number, number];
}

/** The number of the entities of one kind. */
export interface DrawingKindCount {
  kind: string;
  count: number;
}

/** The `drawing` schema: the output of dxf. It describes the file and holds no geometry of an entity. */
export interface DrawingStructure {
  schema: "drawing";
  version: typeof STRUCTURE_VERSION;
  source: "dxf";
  /** The value of $INSUNITS of the header, with the name of the unit. */
  units: { code: number; name: string };
  /** The box that the header gives in $EXTMIN and $EXTMAX. */
  extents?: DrawingBox;
  layers: DrawingLayer[];
  /** The blocks, each with the number of its entities that the engine draws. */
  blocks: { name: string; entities: number }[];
  /** The entities of the section ENTITIES that the engine draws, by kind. */
  entities: DrawingKindCount[];
  /** The entities of the file that the engine does not draw, by kind. */
  skipped: DrawingKindCount[];
  /** The box of the geometry of each layer, after the block expansion. A drawing with no geometry has none. */
  bounds?: DrawingBox;
}

/** The fields of a LAS tile. The lists follow the order X, Y, Z. */
export interface LasHeader {
  lasVersion: string;
  pointFormat: number;
  pointSize: number;
  pointCount: number;
  pointOffset: number;
  scale: number[];
  offset: number[];
  min: number[];
  max: number[];
}

/** The LAS structure output contains only the header. */
export interface LasStructure extends LasHeader {
  schema: "las";
  version: typeof STRUCTURE_VERSION;
  source: "las";
}
/** The permitted image tags of a DICOM preview. No demographic or free text field is permitted. */
export interface DicomStructure {
  schema: "dicom";
  version: typeof STRUCTURE_VERSION;
  source: "dicom";
  transferSyntax: string;
  rows: number;
  columns: number;
  frames: number;
  photometric: "MONOCHROME1" | "MONOCHROME2" | "RGB";
  samplesPerPixel: number;
  bitsAllocated: number;
  bitsStored: number;
  pixelRepresentation: number;
  planarConfiguration?: number;
}

/** A dataset attribute. A large integer or a number that is not finite uses text. */
export interface DatasetAttribute {
  name: string;
  type: string;
  values: (string | number)[];
}

/** The dataset schema gives the dimensions, variables and attributes of a file without its data arrays. */
export interface DatasetStructure {
  schema: "dataset";
  version: 1;
  source: "netcdf" | "hdf5" | "netcdf4";
  format: string;
  dimensions: { name: string; length: number; unlimited: boolean }[];
  attributes: DatasetAttribute[];
  variables: { name: string; type: string; dimensions: string[]; shape: number[]; attributes: DatasetAttribute[] }[];
}

/** The PLY JSON output. A point cloud gives zero triangles. */
export interface PlySummary {
  elements: Record<string, number> & { vertex: number };
  triangles: number;
}
