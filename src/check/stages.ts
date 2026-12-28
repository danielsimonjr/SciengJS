import { isRenderError, RenderError } from "../errors.ts";
import { addFault, errorDiagnostic, isSourceFault, warningDiagnostic, type Diagnostic } from "../diagnostics.ts";
import type { InputType } from "../types.ts";

/** The limits of the stages that a check reads from the configuration. */
export interface CheckLimits {
  /** The allocation limit of a check, in MiB. */
  maxMemoryMb?: number;
  /** The cap of the length of one math source, in characters. */
  maxMathChars: number;
  /** The cap of the sum of the \ce and \pu argument lengths of one math source, in characters. */
  maxChemChars: number;
  /** The node limit of one CAD document. */
  maxCadNodes: number;
  /** The facet limit of one CAD model. */
  maxCadFacets: number;
}

/** The input types whose stage has a check. Each other type gives one I_NO_CHECK diagnostic. */
export const CHECKED_TYPES = ["dot", "mermaid", "math", "mathml", "plot", "jcamp", "sdf", "sysml", "bpmn", "scxml", "cmmn", "modelica", "dmn", "graphml", "gexf", "touchstone", "newick", "wavedrom", "vcd", "geojson", "wkt", "gpx", "dxf", "cad", "xyz", "pdb", "cif", "mdz", "ipynb", "lean", "yaml", "fits", "cdf", "usda", "usdc", "usdz", "ply", "las", "dicom", "netcdf", "hdf5", "netcdf4"] as const satisfies readonly InputType[];

/** The checked input types whose source is bytes. */
type ByteCheckedType = "mdz" | "fits" | "cdf" | "usdc" | "usdz" | "ply" | "las" | "dicom" | "netcdf" | "hdf5" | "netcdf4";

/** The result of the reader of one stage: the faults that it collected and the warning texts. A reader can also throw a fault. */
interface Findings {
  errors: RenderError[];
  warnings: string[];
}

/** The reader of one stage. It loads the modules of its stage only when it runs. */
type StageCheck = (source: string, limits: CheckLimits, findings: Findings) => Promise<Diagnostic | undefined | void>;

const NO_CHECK_MERMAID: Diagnostic = {
  code: "I_NO_CHECK",
  severity: "info",
  message: "the browser stage draws this Mermaid type; the engine has no check for it",
};

/** The Graphviz parser reads the source, with no layout. It stops at the first syntax error. */
const checkDotSource: StageCheck = async (source, _limits, findings) => {
  const { checkDot } = await import("../graph/dot.ts");
  findings.warnings.push(...(await checkDot(source)));
};

/**
 * The native readers of the class, state and sequence diagrams read the source with the strict grammar. A reader
 * continues after a line outside the grammar, so the list holds each fault. A type of the browser stage has no check.
 */
const checkMermaidSource: StageCheck = async (source, _limits, findings) => {
  const { prepare, routesToBrowser } = await import("../mermaid/common.ts");
  if (routesToBrowser(source)) return NO_CHECK_MERMAID;
  const src = prepare(source, {}, [], findings.errors);
  // The warnings of the scan stay when a reader throws later, for example at the nesting limit.
  findings.warnings = src.warnings;
  if (src.kind === "class") (await import("../mermaid/class.ts")).parseClassDiagram(src);
  else if (src.kind === "state") (await import("../mermaid/state.ts")).parseStateDiagram(src);
  else (await import("../mermaid/sequence.ts")).parseSequenceDiagram(src);
  return undefined;
};

/** The length check, the nesting scan and the TeX parser of MathJax read the source. MathJax stops at the first error. */
const checkMathSource: StageCheck = async (source, limits) => {
  const { checkMathChars } = await import("../math/source.ts");
  checkMathChars(source, limits.maxMathChars);
  const { checkMath } = await import("../math/tex.ts");
  await checkMath(source, { display: true, maxChemChars: limits.maxChemChars });
};

/** The strict XML reader and the MathML checker read the source. They stop at the first fault. The check loads no MathJax module. */
const checkMathmlSource: StageCheck = async (source, limits, findings) => {
  const { readMathml } = await import("../math/mathml.ts");
  findings.warnings.push(...readMathml(source, limits.maxMathChars).warnings);
};

/**
 * The reader of the Plotly subset reads the figure and continues after a fault of a key or a value. When the reader
 * finds no fault, the plotter runs, because it finds the faults of the layout. The check drops the SVG of the plotter.
 */
const checkPlotSource: StageCheck = async (source, _limits, findings) => {
  const { readPlotFigure } = await import("../plot/reader.ts");
  const faults: string[] = [];
  let read: ReturnType<typeof readPlotFigure> | undefined;
  try {
    read = readPlotFigure(source, { faults });
  } finally {
    for (const message of faults) findings.errors.push(new RenderError("E_INPUT", message));
  }
  if (faults.length > 0) return;
  const { plotToSvg } = await import("../plot/plotter.ts");
  findings.warnings.push(...plotToSvg(read.figure).warnings);
};

/**
 * The record reader reads the SD file and stops at its first fault. Then the Molfile check reads each record, and each
 * record with a bad Molfile gives one fault. The toolkit does not load.
 */
const checkSdfSource: StageCheck = async (source, _limits, findings) => {
  const { checkSdfRecord, readSdf } = await import("../chem/sdf.ts");
  for (const record of readSdf(source)) {
    try {
      checkSdfRecord(record);
    } catch (error) {
      if (!isRenderError(error) || !isSourceFault(error)) throw error;
      addFault(findings.errors, error);
    }
  }
};

/** The JCAMP-DX reader reads the source and stops at the first fault. Then the plotter runs, and the check drops its SVG. */
const checkJcampSource: StageCheck = async (source, _limits, findings) => {
  const { jcampToFigure } = await import("../plot/jcamp.ts");
  const { figure } = jcampToFigure(source);
  const { plotToSvg } = await import("../plot/plotter.ts");
  findings.warnings.push(...plotToSvg(figure).warnings);
};

/** The tokenizer, the parser and the name resolver read the source. The parser stops at the first fault. */
const checkSysmlSource: StageCheck = async (source, _limits, findings) => {
  const { parseSysml } = await import("../sysml/parse.ts");
  findings.warnings.push(...parseSysml(source, false).warnings);
};

/** The XML reader and the BPMN mapper read the source. The reader stops at the first fault. The check draws nothing. */
const checkBpmnSource: StageCheck = async (source, _limits, findings) => {
  const { readBpmn } = await import("../bpmn/model.ts");
  findings.warnings.push(...readBpmn(source).warnings);
};

/** The XML reader and the CMMN mapper read the source and check each reference. The reader stops at the first fault. The check draws nothing. */
const checkCmmnSource: StageCheck = async (source, _limits, findings) => {
  const { readCmmn } = await import("../cmmn/model.ts");
  findings.warnings.push(...readCmmn(source).warnings);
};

/** The Modelica tokenizer and the parser read the source and check each class. The parser stops at the first fault. The check draws nothing and reads no option. */
const checkModelicaSource: StageCheck = async (source, _limits, findings) => {
  const { parseModelica } = await import("../modelica/parse.ts");
  findings.warnings.push(...parseModelica(source).warnings);
};

/** The XML reader and the SCXML mapper read the source and check each reference. The reader stops at the first fault. The check draws nothing. */
const checkScxmlSource: StageCheck = async (source, _limits, findings) => {
  const { readScxml } = await import("../scxml/model.ts");
  findings.warnings.push(...readScxml(source).warnings);
};

/** The Touchstone reader reads the source with the default options and builds the figure. The check draws nothing. */
const checkTouchstoneSource: StageCheck = async (source, _limits, findings) => {
  const { touchstoneToFigure } = await import("../plot/touchstone.ts");
  findings.warnings.push(...touchstoneToFigure(source).warnings);
};

/** The GeoJSON reader reads the source, with no projection and no drawing. The reader stops at the first fault. */
const checkGeoJsonSource: StageCheck = async (source, _limits, findings) => {
  const { readGeoJson } = await import("../geojson/reader.ts");
  findings.warnings.push(...readGeoJson(source).warnings);
};

/** The WKT reader or the GPX mapper reads the source, with no projection and no drawing. The reader stops at the first fault. */
const checkMapSource = (type: "wkt" | "gpx"): StageCheck => async (source, _limits, findings) => {
  const { readMapSource } = await import("../geojson/source.ts");
  findings.warnings.push(...readMapSource(type, source).warnings);
};

/** The Newick reader reads the source, with no layout. The reader stops at the first fault. */
const checkNewickSource: StageCheck = async (source) => {
  const { readNewick } = await import("../newick/reader.ts");
  readNewick(source);
};

/** The WaveJSON reader reads the source. The reader stops at the first fault. The check draws nothing. */
const checkWavedromSource: StageCheck = async (source, _limits, findings) => {
  const { readWaveJson } = await import("../wavedrom/reader.ts");
  findings.warnings.push(...readWaveJson(source).warnings);
};

/** The VCD reader and the sampling of the default window read the source. The reader stops at the first fault. The check draws nothing. */
const checkVcdSource: StageCheck = async (source, _limits, findings) => {
  const { readVcd } = await import("../vcd/reader.ts");
  const { sampleVcd } = await import("../vcd/sample.ts");
  findings.warnings.push(...sampleVcd(readVcd(source)).warnings);
};

/** The XML reader and the DMN mapper read the source, with each decision table. The reader stops at the first fault. The check draws nothing. */
const checkDmnSource: StageCheck = async (source, _limits, findings) => {
  const { readDmn } = await import("../dmn/model.ts");
  findings.warnings.push(...readDmn(source).warnings);
};

/**
 * The XML reader and the reader of the format read the source, and the label selection runs with no option. The
 * reader stops at the first fault. The check draws nothing, so no limit of a layout engine applies.
 */
const checkNetworkSource = (format: "graphml" | "gexf"): StageCheck => async (source, _limits, findings) => {
  const { readNetwork } = await import("../network/render.ts");
  const { selectLabel } = await import("../network/labels.ts");
  const graph = readNetwork(format, source);
  findings.warnings.push(...graph.warnings);
  selectLabel(graph);
};

/** The DXF reader and the block expansion read the source, with each layer. The reader stops at the first fault. The check draws nothing. */
const checkDxfSource = async (source: string | Uint8Array, _limits: CheckLimits, findings: Findings): Promise<Diagnostic | undefined> => {
  const { readDxf } = await import("../dxf/reader.ts");
  const { expandDrawing } = await import("../dxf/expand.ts");
  const { DxfByteError } = await import("../dxf/binary.ts");
  try {
    const drawing = readDxf(source);
    findings.warnings.push(...drawing.warnings, ...expandDrawing(drawing).warnings);
  } catch (error) {
    if (error instanceof DxfByteError) return { ...errorDiagnostic(error), byteOffset: error.byteOffset };
    throw error;
  }
  return undefined;
};

/** The check of the CAD document reads the source. It builds no solid. The walk stops at the first bad value. */
const checkCadSource: StageCheck = async (source, limits) => {
  const { parseCadDocument } = await import("../mesh/cad-document.ts");
  parseCadDocument(source, { maxNodes: limits.maxCadNodes, maxFacets: limits.maxCadFacets });
};

/** The reader of the molecule type reads the source. The check runs no bond search and builds no mesh. The reader stops at the first fault. */
const checkMoleculeSource = (type: "xyz" | "pdb" | "cif"): StageCheck => async (source, _limits, findings) => {
  const { readMolecule } = await import("../molecule/read.ts");
  findings.warnings.push(...readMolecule(type, source).warnings);
};

/** The reader of one stage whose source is bytes. */
type ByteCheck = (source: Uint8Array, limits: CheckLimits, findings: Findings) => Promise<void>;

/** The reader of the FITS stage reads the headers and checks the size of each data unit and the keywords of each table. It reads no data value and stops at the first fault. */
const checkFitsSource: ByteCheck = async (source, _limits, findings) => {
  const { readFits } = await import("../fits/reader.ts");
  const file = readFits(source);
  findings.warnings.push(...file.warnings);
  const { checkTables, isTileImage } = await import("../fits/table.ts");
  checkTables(file);
  for (const unit of file.units) {
    if (isTileImage(unit) && unit.cards.some(c => c.keyword === "ZNAXIS")) (await import("../fits/tiles.ts")).checkTiles(source, unit);
  }
};

/** The USD text reader reads the source and builds each mesh. The reader stops at the first fault. The check draws nothing. */
const checkUsdaSource: StageCheck = async (source, limits, findings) => {
  const { readUsda } = await import("../mesh/usda-mesh.ts");
  findings.warnings.push(...readUsda(source, limits.maxCadFacets).warnings);
};
/** Checks LAS record boundaries without any point allocation. */
const checkLasSource: ByteCheck = async source => {
  const { lasHeader } = await import("../mesh/las.ts");
  lasHeader(source);
};

/** Checks all DICOM image frames without producing a preview. */
const checkDicomSource: ByteCheck = async source => {
  const { readDicom } = await import("../dicom/reader.ts");
  readDicom(source);
};

/** Checks the header and each data span of a classic netCDF file. */
const checkNetcdfSource: ByteCheck = async (source) => {
  const { readNetcdf } = await import("../netcdf/reader.ts");
  readNetcdf(source);
};

/** The reader of the CDF stage reads the records and the index of each variable. It reads no value of a variable and stops at the first fault. */
const checkCdfSource: ByteCheck = async (source, _limits, findings) => {
  const { readCdf } = await import("../cdf/records.ts");
  findings.warnings.push(...readCdf(source).warnings);
};

/** The package reader and the USD text reader read the source. The readers stop at the first fault. The check draws nothing. */
const checkUsdzSource: ByteCheck = async (source, limits, findings) => {
  const { readUsdz } = await import("../mesh/usdz-read.ts");
  findings.warnings.push(...readUsdz(source, limits.maxCadFacets).warnings);
};

/** Checks the PLY header, the data and the indices without a writer. */
const checkPlySource: ByteCheck = async (source, limits, findings) => {
  const { readPly } = await import("../mesh/read-ply.ts");
  findings.warnings.push(...readPly(source, limits.maxCadFacets).warnings);
};

/** Checks the object graph, filters and data locations of an HDF5 source. */
const checkHdf: ByteCheck = async (source, limits, findings) => {
  const { readHdf5 } = await import("../hdf5/reader.ts");
  findings.warnings.push(...readHdf5(source, limits.maxMemoryMb).warnings);
};

/** Reads the binary layer and builds its meshes without an output writer. */
const checkUsdcSource: ByteCheck = async (source, limits, findings) => {
  const { readUsdc } = await import("../mesh/usdc.ts");
  findings.warnings.push(...readUsdc(source, limits.maxCadFacets).warnings);
};

/** Checks the container and its declared files without drawing or executing the document. */
const checkMdzSource: ByteCheck = async (source, limits, findings) => {
  const { MDZ_MAX_BYTES, readMdz } = await import("../mdz/archive.ts");
  try {
    findings.warnings.push(...readMdz(source, limits.maxMemoryMb === undefined ? undefined : Math.min(MDZ_MAX_BYTES, limits.maxMemoryMb * 1048576)).warnings);
  } catch (error) {
    // A bad digest in the input is a source diagnostic. Keep E_INTEGRITY for render and readMdz.
    if (isRenderError(error) && error.code === "E_INTEGRITY") throw new RenderError("E_INPUT", error.message);
    throw error;
  }
};

const BYTE_CHECKS: Record<ByteCheckedType, ByteCheck> = { mdz: checkMdzSource, fits: checkFitsSource, cdf: checkCdfSource, netcdf: checkNetcdfSource, hdf5: checkHdf, netcdf4: checkHdf, usdc: checkUsdcSource, usdz: checkUsdzSource, ply: checkPlySource, las: checkLasSource, dicom: checkDicomSource };

/** The nesting scan, JSON.parse and the reader of the notebook structure read the source. The reader stops at the first fault. The check reads no image and draws nothing. */
const checkNotebookSource: StageCheck = async (source, _limits, findings) => {
  const { readNotebook } = await import("../ipynb/reader.ts");
  findings.warnings.push(...readNotebook(source).warnings);
};

const STAGE_CHECKS: Record<Exclude<(typeof CHECKED_TYPES)[number], ByteCheckedType>, StageCheck> = {
  dot: checkDotSource,
  mermaid: checkMermaidSource,
  math: checkMathSource,
  mathml: checkMathmlSource,
  plot: checkPlotSource,
  sdf: checkSdfSource,
  jcamp: checkJcampSource,
  sysml: checkSysmlSource,
  bpmn: checkBpmnSource,
  scxml: checkScxmlSource,
  cmmn: checkCmmnSource,
  modelica: checkModelicaSource,
  touchstone: checkTouchstoneSource,
  newick: checkNewickSource,
  wavedrom: checkWavedromSource,
  geojson: checkGeoJsonSource,
  wkt: checkMapSource("wkt"),
  gpx: checkMapSource("gpx"),
  vcd: checkVcdSource,
  dmn: checkDmnSource,
  graphml: checkNetworkSource("graphml"),
  gexf: checkNetworkSource("gexf"),
  dxf: checkDxfSource,
  cad: checkCadSource,
  ipynb: checkNotebookSource,
  lean: async (source) => { (await import("../lean/index.ts")).parseLean(source); },
  yaml: async (source) => { (await import("../yaml/index.ts")).parseYaml(source); },
  xyz: checkMoleculeSource("xyz"),
  pdb: checkMoleculeSource("pdb"),
  cif: checkMoleculeSource("cif"),
  usda: checkUsdaSource,
};

/** The diagnostic of an input type whose stage has no check. */
export function noCheck(type: InputType): Diagnostic {
  return { code: "I_NO_CHECK", severity: "info", message: `the ${type} stage has no check; only a render finds a fault of this source` };
}

/** The line of a fault for the sort. A fault with no line goes after each fault with a line. */
function lineOf(error: RenderError): number {
  return error.line ?? Number.POSITIVE_INFINITY;
}

/**
 * Checks one source with the reader of its stage and returns the diagnostics. A text source goes to the reader of a
 * text stage, and a byte source goes to the reader of a byte stage. A source of the other kind has no reader. No output is made. A fault of the
 * source is an `error` diagnostic: each fault that a reader collects, then the fault that stops the reader, in the
 * order of their source lines. Each warning of the reader follows as a `W_STAGE` diagnostic. A thrown value that is
 * not a fault of the source passes through, so the worker maps it as it does for a render.
 */
export async function checkSource(type: InputType, source: string | Uint8Array, limits: CheckLimits): Promise<Diagnostic[]> {
  const textStage = (STAGE_CHECKS as Partial<Record<InputType, StageCheck>>)[type];
  const byteStage = type === "dxf" ? checkDxfSource : (BYTE_CHECKS as Partial<Record<InputType, ByteCheck>>)[type];
  let stage: ((findings: Findings) => Promise<Diagnostic | undefined | void>) | undefined;
  if (typeof source === "string" && textStage !== undefined) stage = (findings) => textStage(source, limits, findings);
  if (typeof source !== "string" && byteStage !== undefined) stage = (findings) => byteStage(source, limits, findings);
  if (stage === undefined) return [noCheck(type)];
  const findings: Findings = { errors: [], warnings: [] };
  let note: Diagnostic | undefined;
  try {
    note = (await stage(findings)) ?? undefined;
  } catch (error) {
    if (!isRenderError(error) || !isSourceFault(error)) throw error;
    findings.errors.push(error);
  }
  if (note !== undefined) return [note];
  const errors = [...findings.errors].sort((left, right) => lineOf(left) - lineOf(right));
  return [...errors.map(errorDiagnostic), ...findings.warnings.map(warningDiagnostic)];
}
