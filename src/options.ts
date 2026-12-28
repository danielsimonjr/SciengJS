import { sourceEntries } from "./interchange/pairs.ts";
import { MAX_SCALE, MAX_SELECTOR_CHARS, MAX_SIDE } from "./browser/input.ts";
import { RenderError } from "./errors.ts";
import { describeNumber, inRange, type NumberRange } from "./range.ts";
import { LABEL_OPTION_MAX, NETWORK_LAYOUTS, RANK_DIRECTIONS } from "./network/options.ts";
import { TABLE_TYPES } from "./plot/table.ts";
import { MAX_TOUCHSTONE_PORTS, TOUCHSTONE_PARAMS_MAX, TOUCHSTONE_VIEWS } from "./plot/touchstone.ts";
import { MAX_MAP_SIDE, MIN_MAP_SIDE } from "./geojson/project.ts";
import { MAX_PROPERTY_NAME_CHARS } from "./geojson/reader.ts";
import { DEFAULT_VCD_CELLS, DEFAULT_VCD_SIGNALS, MAX_VCD_SIGNALS, MAX_VCD_SIGNALS_CHARS } from "./vcd/reader.ts";
import { MAX_UNITS } from "./fits/reader.ts";
import { STRETCHES } from "./fits/stretch.ts";
import { LAS_COLORS, LAS_LIMIT } from "./mesh/las.ts";
import { MAX_FRAMES } from "./dicom/reader.ts";
import { CDF_TIMES, CDF_X_MAX, CDF_Y_MAX } from "./cdf/figure.ts";
import type { RenderOptions } from "./types.ts";

/** An option that is true or false. */
export interface BooleanSpec {
  readonly kind: "boolean";
  readonly doc: string;
}

/** An option that is a finite number inside a range. */
export interface NumberSpec extends NumberRange {
  readonly kind: "number";
  readonly doc: string;
}

/** An option that is a string. The length counts UTF-16 code units. */
export interface StringSpec {
  readonly kind: "string";
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly doc: string;
}

/** An option that is one of a list of strings. */
export interface EnumSpec<V extends string = string> {
  readonly kind: "enum";
  readonly values: readonly V[];
  readonly doc: string;
}

/** One option: its kind, what it allows and one line of documentation. */
export type OptionSpec = BooleanSpec | NumberSpec | StringSpec | EnumSpec;

/** The length units of a STEP or IGES file, as the reader converts them. */
export const LINEAR_UNITS = ["millimeter", "centimeter", "meter", "inch", "foot"] as const;

/** The views of a SysML render. */
export const SYSML_VIEWS = ["bdd", "ibd", "requirements"] as const;

/** The views of a Modelica render. */
export const MODELICA_VIEWS = ["connections", "inheritance", "package"] as const;
/** The layouts of the connection view of a Modelica render. */
export const MODELICA_LAYOUTS = ["auto", "placement"] as const;
/** The longest value of the option `class` of a Modelica render, in characters. A full class name has the same limit. */
export const MODELICA_CLASS_MAX = 1024;

/** The layouts of a Newick tree. */
export const NEWICK_LAYOUTS = ["rectangular", "cladogram"] as const;

/** The projections of a GeoJSON map. */
export const GEOJSON_PROJECTIONS = ["equirectangular", "mercator"] as const;

/** The longest title of a CAD drawing, in characters. */
export const TITLE_MAX = 80;

/** Freezes a value and each object that it holds. A frozen object that it meets again ends the walk of that branch. */
function freezeDeep<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) freezeDeep(child);
  }
  return value;
}

const bool = (doc: string): BooleanSpec => ({ kind: "boolean", doc });
const num = (range: NumberRange, doc: string): NumberSpec => ({ kind: "number", ...range, doc });
const str = (minLength: number | undefined, maxLength: number | undefined, doc: string): StringSpec => ({
  kind: "string",
  ...(minLength === undefined ? {} : { minLength }),
  ...(maxLength === undefined ? {} : { maxLength }),
  doc,
});
const oneOf = <const V extends readonly string[]>(values: V, doc: string): EnumSpec<V[number]> => ({ kind: "enum", values, doc });

const NONE = {} as const;

const LENIENT = bool("Skips a construct outside the supported grammar and reports a warning. Without it, the construct rejects the render.");
/** A png scale with no upper bound: the raster stage limits the pixels. */
const SCALE = num({ min: 0, minExclusive: true }, "The size of the image as a factor of the diagram size.");
/** A png scale of a stage that draws on a page: the page limits the factor. */
const SCALE_CAPPED = num({ min: 0, minExclusive: true, max: MAX_SCALE }, "The size of the image as a factor of the diagram size.");
const WIDTH = num({ integer: true, min: 1, max: MAX_SIDE }, "The width of the page in CSS pixels.");
const HEIGHT = num({ integer: true, min: 1, max: MAX_SIDE }, "The height of the page in CSS pixels.");
const MODEL_PNG = { width: WIDTH, height: HEIGHT, scale: SCALE_CAPPED } as const;
const QUALITY = num({ integer: true, min: 1, max: 100 }, "The quality of the image. A larger number gives a larger file with less loss. The default is 90.");
/** The options of a webp or a jpeg that the pair adds to the options of its svg or model: the capped scale and the quality. */
const IMAGE = { scale: SCALE_CAPPED, quality: QUALITY } as const;
const HTML_PNG = {
  ...MODEL_PNG,
  selector: str(1, MAX_SELECTOR_CHARS, "A CSS selector. The image shows the box of the first element that matches it, not the page."),
} as const;
const USDZ_AXIS = oneOf(["Z", "Y"], "The up axis of the USD package. Use `Y` for ARKit. The default is `Z`.");
const MODEL_FORMAT = oneOf(["u3d", "prc"], "The model in the PDF. The default is `u3d`.");
const LINEAR_UNIT = oneOf(LINEAR_UNITS, "The length unit of the output. The reader converts the unit that the file declares.");
const SYSML = {
  view: oneOf(SYSML_VIEWS, "The view to draw."),
  root: str(1, undefined, "The name of the part definition that the ibd view draws. The ibd view needs it. Other views reject it."),
  lenient: LENIENT,
} as const;
const MODELICA = {
  class: str(1, MODELICA_CLASS_MAX, "The full name of the class that the view `connections` draws, for example `Plant.Tank`. The default is the first class with a `connect`."),
  view: oneOf(MODELICA_VIEWS, "The view to draw. The default is `connections`."),
  layout: oneOf(MODELICA_LAYOUTS, "The layout of the view `connections`. `placement` puts each component at the position of its annotation. The default is `auto`."),
} as const;
const NEWICK = {
  layout: oneOf(NEWICK_LAYOUTS, "The layout of the tree. `rectangular` draws each branch at the scale of its length. `cladogram` puts each leaf at the same position. The default is `rectangular`."),
} as const;
/** The styles of a molecule drawing. */
export const MOLECULE_STYLES = ["ball-stick", "spacefill", "stick"] as const;
const MOLECULE = {
  style: oneOf(MOLECULE_STYLES, "The style of the drawing. `ball-stick` draws small spheres and thin bonds. `spacefill` draws spheres of the display radius and no bond. `stick` draws thick bonds. The default is `ball-stick`, or `stick` for more than 2000 atoms."),
  hydrogens: bool("Shows the hydrogen atoms and their bonds. The default is `true`."),
} as const;
const PDB = {
  ...MOLECULE,
  water: bool("Shows the atoms of the water molecules (the residue `HOH`) and their bonds. The default is `false`."),
} as const;
/** The views of a DMN render. */
export const DMN_VIEWS = ["auto", "diagram", "table"] as const;
/** The longest value of the option `decision` of a DMN render, in characters. */
export const DECISION_MAX = 256;
const DMN = {
  decision: str(1, DECISION_MAX, "The `id` of the decision whose table the engine draws."),
  view: oneOf(DMN_VIEWS, "The view to draw. The default is `auto`: the table of a file with one decision table, else the requirements diagram."),
} as const;
/** The option of the data outputs of a DMN source: the pairs `json` and `md`. */
const DMN_DATA = {
  decision: str(1, DECISION_MAX, "The `id` of the one decision whose table the output holds. The default is each decision table of the file."),
} as const;
const NETWORK_LABEL = str(1, LABEL_OPTION_MAX, "The name of the node attribute that each node shows. The default is `label` or `name` when the file declares it, else the id of the node.");
const NETWORK = {
  layout: oneOf(NETWORK_LAYOUTS, "The layout engine of Graphviz. The default is `dot`. Each engine has its own node limit and edge limit."),
  label: NETWORK_LABEL,
  rankdir: oneOf(RANK_DIRECTIONS, "The direction of the ranks. The option is permitted only with the layout `dot`."),
} as const;
const GEOJSON_PROJECTION = oneOf(GEOJSON_PROJECTIONS, "The projection of the map. `equirectangular` scales the longitude by the cosine of the middle latitude of the data. `mercator` cuts a latitude beyond 85.05113 degrees. The default is `equirectangular`.");
const GEOJSON = {
  projection: GEOJSON_PROJECTION,
  width: num({ integer: true, min: MIN_MAP_SIDE, max: MAX_MAP_SIDE }, "The width of the map page in CSS pixels. The default is 800."),
  height: num({ integer: true, min: MIN_MAP_SIDE, max: MAX_MAP_SIDE }, "The height of the map page in CSS pixels. The default is 600."),
  label: str(1, MAX_PROPERTY_NAME_CHARS, "The name of a property of the features. Its value, a string or a number, is the label of each feature."),
  graticule: bool("Draws a frame, meridians and parallels at a round step, with degree labels. The default is false."),
  scaleBar: bool("Draws a scale bar of a round length in km. Only the projection `equirectangular` has a scale bar. The default is false."),
} as const;
/** The longest value of the option `layers` of a DXF render, in characters. */
export const DXF_LAYERS_MAX = 4096;
const DXF = {
  width: num({ integer: true, min: 64, max: 8192 }, "The width of the page in CSS pixels. The default is 800."),
  height: num({ integer: true, min: 64, max: 8192 }, "The height of the page in CSS pixels. Without it, the height follows the shape of the drawing."),
  layers: str(1, DXF_LAYERS_MAX, "The names of the layers to draw, with a comma between the names. Without it, each layer draws that is on and not frozen."),
} as const;
/** The longest title of a table figure, in characters. */
export const TABLE_TITLE_MAX = 200;
const TABLE = {
  x: str(1, undefined, "The column of the horizontal axis: a column name, or a column number from 1. Without it, the value is the record number."),
  y: str(1, undefined, "One or more columns to draw, as one CSV record. Without it, the figure shows each column that is not the `x` column."),
  type: oneOf(TABLE_TYPES, "The trace type. The default is `line`."),
  header: bool("The first record holds the column names. The default is true. Without a header, the name of column N is `column N`."),
  title: str(1, TABLE_TITLE_MAX, "The title of the figure."),
} as const;
const TOUCHSTONE = {
  ports: num({ integer: true, min: 1, max: MAX_TOUCHSTONE_PORTS }, "The port count of the file. Without it, the count comes from the first data line."),
  view: oneOf(TOUCHSTONE_VIEWS, "The value of the vertical axis: the magnitude in dB, the phase in degrees or the VSWR. The default is `db`."),
  params: str(1, TOUCHSTONE_PARAMS_MAX, "The parameters to draw, with a comma between them, such as `S11,S21`. Without it, the figure shows each parameter of the view."),
  title: str(1, TABLE_TITLE_MAX, "The title of the figure."),
} as const;
/**
 * The options of the image outputs of an SD file. The backend has the rules that span two of them. The three bounds
 * are the limits MAX_SDF_RECORDS, MAX_SDF_COLUMNS and MAX_SDF_NAME_CHARS of the chem stage. This module imports no
 * module of that stage, and a test compares the numbers.
 */
const SDF = {
  record: num({ integer: true, min: 1, max: 1000 }, "The number of the record to draw. The default is 1. It cannot be used with `columns`."),
  columns: num({ integer: true, min: 1, max: 8 }, "The number of columns of a grid. With it, the image is a grid of the first 64 records."),
  label: str(1, 80, "The name of a data field. The grid shows the value of that field under each structure. It needs `columns`."),
} as const;
/** The options of the window of a VCD render. A time is a whole number of the timescale units of the dump. */
const TIME = { integer: true, max: Number.MAX_SAFE_INTEGER } as const;
const VCD = {
  signals: str(1, MAX_VCD_SIGNALS_CHARS, `The signals to show, as a comma list of names or of paths such as \`top.cpu.clk\`: ${MAX_VCD_SIGNALS} at most. The default is the first ${DEFAULT_VCD_SIGNALS} signals of the dump.`),
  from: num({ ...TIME, min: 0 }, "The first time of the window, in the time units of the dump. The default is the first time of the dump."),
  to: num({ ...TIME, min: 1 }, `The time where the window ends. The default is ${DEFAULT_VCD_CELLS} steps after \`from\`, and not after the last time of the dump plus 1 step.`),
  step: num({ ...TIME, min: 1 }, "The time of one cell. The default is the smallest time between two changes of the signals in the window."),
} as const;
/** The point selection and colour of a LAS tile. */
const LAS = {
  color: oneOf(LAS_COLORS, "The colour method of the points. The default is `class`. The method `rgb` needs a colour in the file."),
  maxPoints: num({ integer: true, min: 1, max: LAS_LIMIT }, "The maximum number of points to draw. The default is 100000."),
} as const;
/** The frame and grey window of a DICOM preview. */
const DICOM = {
  frame: num({ integer: true, min: 1, max: MAX_FRAMES }, "The frame of the image, from 1. The default is 1."),
  windowCenter: num({}, "The centre of the grey window. Give the width also."),
  windowWidth: num({ min: 1 }, "The width of the grey window. Give the centre also."),
} as const;
/** The options of a classic netCDF array. */
const NETCDF = {
  variable: str(1, 256, "The numeric variable to draw. The default is the first array other than a coordinate."),
  x: str(1, 256, "The horizontal coordinate of a plot. The default is the coordinate of the last dimension, then the index."),
  slice: num({ integer: true, min: 0 }, "The row of a plot or the plane of an image, from 0. The default is 0."),
} as const;

/** The options of a figure of a CDF file. */
const CDF = {
  x: str(1, CDF_X_MAX, "The variable of the horizontal axis. Without it, the horizontal value is the record number, from 0."),
  y: str(1, CDF_Y_MAX, "One or more variables to draw, with a comma between the names. A render needs this option."),
  time: oneOf(CDF_TIMES, "The form of a time variable on the horizontal axis: seconds from its first value, or dates in UTC. The default is `seconds`."),
  title: str(1, TABLE_TITLE_MAX, "The title of the figure."),
} as const;
/** The options of an image of a FITS file. */
const FITS_IMAGE = {
  hdu: num({ integer: true, min: 0, max: MAX_UNITS - 1 }, "The index of the unit to draw: an image or a table. The primary unit is 0. The default is the first image of two or three axes, or the first table of a file with no such image."),
  plane: num({ integer: true, min: 1 }, "The plane of a cube, from 1. The default is 1."),
  stretch: oneOf(STRETCHES, "The curve from a pixel value to a grey level. The default is `linear`."),
  min: num({}, "The pixel value that draws black. The default is a percentile of the pixel values."),
  max: num({}, "The pixel value that draws white. The default is a percentile of the pixel values."),
  percentile: num({ min: 50, minExclusive: true, max: 100 }, "The percentile of the pixel values that draws white. The value 100 less this number gives the percentile that draws black. The default is 99.5."),
} as const;
/** The options of a figure of a table of a FITS file. An image takes none of them but `hdu`. */
const FITS_TABLE = {
  x: str(1, undefined, "For a table: the column of the horizontal axis, as a column name or a column number from 1. Without it, the value is the row number."),
  y: str(1, undefined, "For a table: one or more columns to draw, as one CSV record. Without it, the figure shows each number column that is not the `x` column."),
  type: oneOf(TABLE_TYPES, "For a table: the trace type. The default is `line`."),
  title: str(1, TABLE_TITLE_MAX, "For a table: the title of the figure."),
} as const;
const FITS_FIGURE = { hdu: num({ integer: true, min: 0, max: MAX_UNITS - 1 }, "The index of the table unit. The primary unit is 0. The default is the first table of the file."), ...FITS_TABLE } as const;
const CAD_MD = {
  overhang: num({ min: 0, minExclusive: true, max: 90, maxExclusive: true }, "The overhang angle in degrees. A face that leans more than this angle needs support."),
  minWall: num({ min: 0, minExclusive: true }, "The thinnest wall that the check accepts, in millimeters."),
  minGap: num({ min: 0, minExclusive: true }, "The narrowest gap that the check accepts, in millimeters."),
} as const;
const HTML_MD = {
  browser: bool("Loads the page in the browser stage first, so that the converter reads the DOM after the page scripts run."),
  downloadImages: bool("Saves each image as an asset. The download follows the network rules of the configuration."),
} as const;
const MARKDOWN = {
  strict: bool("Rejects the render when a diagram block fails. Without it, the block becomes an error box and a warning."),
} as const;
/** The options of a notebook render. The `md` pair draws nothing, so that pair has no `strict`. */
const NOTEBOOK_MD = {
  outputs: bool("Shows the stored outputs of the code cells. The default is true. With false, the result holds no output."),
  code: bool("Shows the code cells. The default is true. With false, the result holds the text and the outputs only."),
} as const;
const NOTEBOOK = {
  strict: bool("Rejects the render when a diagram block, an image or a formula fails. Without it, the fault becomes a warning and a fallback."),
  ...NOTEBOOK_MD,
} as const;
const MARGIN = num({ min: 0 }, "The margin around the picture, in points.");
const Z = num({}, "The height of a section of the solid, in millimeters. Without it, the drawing is the outline of the solid.");
/** The one option of the drawing of a CAD model: the title of the title block. */
const DRAWING = { title: str(1, TITLE_MAX, "The title of the drawing. The default is the name of the model, or `model`.") } as const;

/**
 * The options of each pair of input type and output format. The table is the one source of the TypeScript type of the
 * options, of the check that `render` runs, and of the option tables of the README. A pair with no option has an
 * empty row. A rule that spans several options stays in the backend. The package exports the table, so that an adapter
 * can read the options of a pair. The table is frozen at every level, so that a consumer cannot change a check.
 */
export const OPTION_TABLE = freezeDeep({
  "dot:svg": NONE,
  "dot:png": { scale: SCALE },
  "dot:webp": IMAGE,
  "dot:jpeg": IMAGE,
  "dot:pdf": NONE,
  "dot:json": NONE,
  "mermaid:svg": { lenient: LENIENT },
  "mermaid:png": { lenient: LENIENT, scale: SCALE_CAPPED },
  "mermaid:webp": { lenient: LENIENT, ...IMAGE },
  "mermaid:jpeg": { lenient: LENIENT, ...IMAGE },
  "mermaid:pdf": { lenient: LENIENT },
  "mermaid:json": { lenient: LENIENT },
  "math:svg": NONE,
  "math:png": { scale: SCALE },
  "math:webp": IMAGE,
  "math:jpeg": IMAGE,
  "math:pdf": NONE,
  "math:mathml": NONE,
  "tikz:svg": { margin: MARGIN },
  "tikz:png": { margin: MARGIN, scale: SCALE_CAPPED },
  "tikz:webp": { margin: MARGIN, ...IMAGE },
  "tikz:jpeg": { margin: MARGIN, ...IMAGE },
  "tikz:pdf": { margin: MARGIN },
  "plot:svg": { lenient: LENIENT },
  "plot:png": { lenient: LENIENT, scale: SCALE },
  "plot:webp": { lenient: LENIENT, ...IMAGE },
  "plot:jpeg": { lenient: LENIENT, ...IMAGE },
  "plot:pdf": { lenient: LENIENT },
  "plot:html": { lenient: LENIENT },
  "plot:json": { lenient: LENIENT },
  "csv:svg": TABLE,
  "csv:png": { ...TABLE, scale: SCALE },
  "csv:webp": { ...TABLE, ...IMAGE },
  "csv:jpeg": { ...TABLE, ...IMAGE },
  "csv:pdf": TABLE,
  "csv:html": TABLE,
  "csv:json": TABLE,
  "tsv:svg": TABLE,
  "tsv:png": { ...TABLE, scale: SCALE },
  "tsv:webp": { ...TABLE, ...IMAGE },
  "tsv:jpeg": { ...TABLE, ...IMAGE },
  "tsv:pdf": TABLE,
  "tsv:html": TABLE,
  "tsv:json": TABLE,
  "jcamp:svg": NONE,
  "jcamp:png": { scale: SCALE },
  "jcamp:webp": IMAGE,
  "jcamp:jpeg": IMAGE,
  "jcamp:pdf": NONE,
  "jcamp:html": NONE,
  "jcamp:json": NONE,
  "smiles:svg": NONE,
  "smiles:png": { scale: SCALE },
  "smiles:webp": IMAGE,
  "smiles:jpeg": IMAGE,
  "smiles:pdf": NONE,
  "mol:svg": NONE,
  "mol:png": { scale: SCALE },
  "mol:webp": IMAGE,
  "mol:jpeg": IMAGE,
  "mol:pdf": NONE,
  "sdf:svg": SDF,
  "sdf:png": { ...SDF, scale: SCALE },
  "sdf:webp": { ...SDF, ...IMAGE },
  "sdf:jpeg": { ...SDF, ...IMAGE },
  "sdf:pdf": SDF,
  "sdf:json": NONE,
  "sysml:svg": SYSML,
  "sysml:png": { ...SYSML, scale: SCALE_CAPPED },
  "sysml:webp": { ...SYSML, ...IMAGE },
  "sysml:jpeg": { ...SYSML, ...IMAGE },
  "sysml:pdf": SYSML,
  "sysml:json": SYSML,
  "wavedrom:svg": NONE,
  "wavedrom:png": { scale: SCALE },
  "wavedrom:webp": IMAGE,
  "wavedrom:jpeg": IMAGE,
  "wavedrom:pdf": NONE,
  "vcd:svg": VCD,
  "vcd:png": { ...VCD, scale: SCALE },
  "vcd:webp": { ...VCD, ...IMAGE },
  "vcd:jpeg": { ...VCD, ...IMAGE },
  "vcd:pdf": VCD,
  "vcd:json": VCD,
  "bpmn:svg": NONE,
  "bpmn:png": { scale: SCALE_CAPPED },
  "bpmn:webp": IMAGE,
  "bpmn:jpeg": IMAGE,
  "bpmn:pdf": NONE,
  "scxml:svg": NONE,
  "scxml:png": { scale: SCALE_CAPPED },
  "scxml:webp": IMAGE,
  "scxml:jpeg": IMAGE,
  "scxml:pdf": NONE,
  "scxml:json": NONE,
  "cmmn:svg": NONE,
  "cmmn:png": { scale: SCALE_CAPPED },
  "cmmn:webp": IMAGE,
  "cmmn:jpeg": IMAGE,
  "cmmn:pdf": NONE,
  "cmmn:json": NONE,
  "modelica:svg": MODELICA,
  "modelica:png": { ...MODELICA, scale: SCALE_CAPPED },
  "modelica:webp": { ...MODELICA, ...IMAGE },
  "modelica:jpeg": { ...MODELICA, ...IMAGE },
  "modelica:pdf": MODELICA,
  "modelica:json": MODELICA,
  "touchstone:svg": TOUCHSTONE,
  "touchstone:png": { ...TOUCHSTONE, scale: SCALE },
  "touchstone:webp": { ...TOUCHSTONE, ...IMAGE },
  "touchstone:jpeg": { ...TOUCHSTONE, ...IMAGE },
  "touchstone:pdf": TOUCHSTONE,
  "touchstone:html": TOUCHSTONE,
  "touchstone:json": TOUCHSTONE,
  "newick:svg": NEWICK,
  "newick:png": { ...NEWICK, scale: SCALE },
  "newick:webp": { ...NEWICK, ...IMAGE },
  "newick:jpeg": { ...NEWICK, ...IMAGE },
  "newick:pdf": NEWICK,
  "newick:json": NONE,
  "dmn:svg": DMN,
  "dmn:png": { ...DMN, scale: SCALE_CAPPED },
  "dmn:webp": { ...DMN, ...IMAGE },
  "dmn:jpeg": { ...DMN, ...IMAGE },
  "dmn:pdf": DMN,
  "dmn:json": DMN_DATA,
  "dmn:md": DMN_DATA,
  "dmn:mdz": DMN_DATA,
  "mathml:svg": NONE,
  "mathml:png": { scale: SCALE },
  "mathml:webp": IMAGE,
  "mathml:jpeg": IMAGE,
  "mathml:pdf": NONE,
  "graphml:svg": NETWORK,
  "graphml:png": { ...NETWORK, scale: SCALE_CAPPED },
  "graphml:webp": { ...NETWORK, ...IMAGE },
  "graphml:jpeg": { ...NETWORK, ...IMAGE },
  "graphml:pdf": NETWORK,
  "graphml:json": { label: NETWORK_LABEL },
  "gexf:svg": NETWORK,
  "gexf:png": { ...NETWORK, scale: SCALE_CAPPED },
  "gexf:webp": { ...NETWORK, ...IMAGE },
  "gexf:jpeg": { ...NETWORK, ...IMAGE },
  "gexf:pdf": NETWORK,
  "gexf:json": { label: NETWORK_LABEL },
  "geojson:svg": GEOJSON,
  "geojson:png": { ...GEOJSON, scale: SCALE },
  "geojson:webp": { ...GEOJSON, ...IMAGE },
  "geojson:jpeg": { ...GEOJSON, ...IMAGE },
  "geojson:pdf": GEOJSON,
  "geojson:json": { projection: GEOJSON_PROJECTION },
  "wkt:svg": GEOJSON,
  "wkt:png": { ...GEOJSON, scale: SCALE },
  "wkt:webp": { ...GEOJSON, ...IMAGE },
  "wkt:jpeg": { ...GEOJSON, ...IMAGE },
  "wkt:pdf": GEOJSON,
  "wkt:json": { projection: GEOJSON_PROJECTION },
  "gpx:svg": GEOJSON,
  "gpx:png": { ...GEOJSON, scale: SCALE },
  "gpx:webp": { ...GEOJSON, ...IMAGE },
  "gpx:jpeg": { ...GEOJSON, ...IMAGE },
  "gpx:pdf": GEOJSON,
  "gpx:json": { projection: GEOJSON_PROJECTION },
  "dxf:svg": DXF,
  "dxf:png": { ...DXF, scale: SCALE },
  "dxf:webp": { ...DXF, ...IMAGE },
  "dxf:jpeg": { ...DXF, ...IMAGE },
  "dxf:pdf": DXF,
  "dxf:json": NONE,
  "step:html": { linearUnit: LINEAR_UNIT },
  "step:png": { ...MODEL_PNG, linearUnit: LINEAR_UNIT },
  "step:webp": { ...MODEL_PNG, quality: QUALITY, linearUnit: LINEAR_UNIT },
  "step:jpeg": { ...MODEL_PNG, quality: QUALITY, linearUnit: LINEAR_UNIT },
  "step:glb": { linearUnit: LINEAR_UNIT },
  "step:usda": { linearUnit: LINEAR_UNIT },
  "step:usdz": { linearUnit: LINEAR_UNIT, upAxis: USDZ_AXIS },
  "step:u3d": { linearUnit: LINEAR_UNIT },
  "step:pdf3d": { linearUnit: LINEAR_UNIT, modelFormat: MODEL_FORMAT },
  "step:prc": { linearUnit: LINEAR_UNIT },
  "step:dxf": { z: Z },
  "step:svg": DRAWING,
  "step:pdf": DRAWING,
  "iges:html": { linearUnit: LINEAR_UNIT },
  "iges:png": { ...MODEL_PNG, linearUnit: LINEAR_UNIT },
  "iges:webp": { ...MODEL_PNG, quality: QUALITY, linearUnit: LINEAR_UNIT },
  "iges:jpeg": { ...MODEL_PNG, quality: QUALITY, linearUnit: LINEAR_UNIT },
  "iges:glb": { linearUnit: LINEAR_UNIT },
  "iges:usda": { linearUnit: LINEAR_UNIT },
  "iges:usdz": { linearUnit: LINEAR_UNIT, upAxis: USDZ_AXIS },
  "iges:u3d": { linearUnit: LINEAR_UNIT },
  "iges:pdf3d": { linearUnit: LINEAR_UNIT, modelFormat: MODEL_FORMAT },
  "iges:prc": { linearUnit: LINEAR_UNIT },
  "iges:dxf": { z: Z },
  "iges:svg": DRAWING,
  "iges:pdf": DRAWING,
  "brep:html": NONE,
  "brep:png": MODEL_PNG,
  "brep:webp": { ...MODEL_PNG, quality: QUALITY },
  "brep:jpeg": { ...MODEL_PNG, quality: QUALITY },
  "brep:glb": NONE,
  "brep:usda": NONE,
  "brep:usdz": { upAxis: USDZ_AXIS },
  "brep:u3d": NONE,
  "brep:pdf3d": { modelFormat: MODEL_FORMAT },
  "brep:prc": NONE,
  "brep:dxf": { z: Z },
  "brep:svg": DRAWING,
  "brep:pdf": DRAWING,
  "stl:html": NONE,
  "stl:png": MODEL_PNG,
  "stl:webp": { ...MODEL_PNG, quality: QUALITY },
  "stl:jpeg": { ...MODEL_PNG, quality: QUALITY },
  "stl:glb": NONE,
  "stl:usda": NONE,
  "stl:usdz": { upAxis: USDZ_AXIS },
  "stl:u3d": NONE,
  "stl:pdf3d": { modelFormat: MODEL_FORMAT },
  "stl:prc": NONE,
  "stl:dxf": { z: Z },
  "glb:html": NONE,
  "glb:png": MODEL_PNG,
  "glb:webp": { ...MODEL_PNG, quality: QUALITY },
  "glb:jpeg": { ...MODEL_PNG, quality: QUALITY },
  "glb:stl": NONE,
  "glb:usda": NONE,
  "glb:usdz": { upAxis: USDZ_AXIS },
  "glb:u3d": NONE,
  "glb:pdf3d": { modelFormat: MODEL_FORMAT },
  "glb:prc": NONE,
  "glb:dxf": { z: Z },
  "usda:html": NONE,
  "usda:png": MODEL_PNG,
  "usda:webp": { ...MODEL_PNG, quality: QUALITY },
  "usda:jpeg": { ...MODEL_PNG, quality: QUALITY },
  "usda:glb": NONE,
  "usda:stl": NONE,
  "usda:usdz": { upAxis: USDZ_AXIS },
  "usda:u3d": NONE,
  "usda:pdf3d": { modelFormat: MODEL_FORMAT },
  "usda:prc": NONE,
  "usda:dxf": { z: Z },
  "usda:svg": DRAWING,
  "usda:pdf": DRAWING,
  "usdc:html": NONE,
  "usdc:png": MODEL_PNG,
  "usdc:webp": { ...MODEL_PNG, quality: QUALITY },
  "usdc:jpeg": { ...MODEL_PNG, quality: QUALITY },
  "usdc:glb": NONE,
  "usdc:stl": NONE,
  "usdc:usdz": { upAxis: USDZ_AXIS },
  "usdc:u3d": NONE,
  "usdc:pdf3d": { modelFormat: MODEL_FORMAT },
  "usdc:prc": NONE,
  "usdc:dxf": { z: Z },
  "usdc:svg": DRAWING,
  "usdc:pdf": DRAWING,
  "usdz:html": NONE,
  "usdz:png": MODEL_PNG,
  "usdz:webp": { ...MODEL_PNG, quality: QUALITY },
  "usdz:jpeg": { ...MODEL_PNG, quality: QUALITY },
  "usdz:glb": NONE,
  "usdz:stl": NONE,
  "usdz:usda": NONE,
  "usdz:u3d": NONE,
  "usdz:pdf3d": { modelFormat: MODEL_FORMAT },
  "usdz:prc": NONE,
  "usdz:dxf": { z: Z },
  "usdz:svg": DRAWING,
  "usdz:pdf": DRAWING,
  "stl:svg": DRAWING,
  "stl:pdf": DRAWING,
  "glb:svg": DRAWING,
  "glb:pdf": DRAWING,
  "obj:html": NONE,
  "obj:png": MODEL_PNG,
  "obj:webp": { ...MODEL_PNG, quality: QUALITY },
  "obj:jpeg": { ...MODEL_PNG, quality: QUALITY },
  "obj:glb": NONE,
  "obj:stl": NONE,
  "obj:usda": NONE,
  "obj:usdz": { upAxis: USDZ_AXIS },
  "obj:u3d": NONE,
  "obj:pdf3d": { modelFormat: MODEL_FORMAT },
  "obj:prc": NONE,
  "obj:dxf": { z: Z },
  "obj:svg": DRAWING,
  "obj:pdf": DRAWING,
  "ply:html": NONE,
  "ply:png": MODEL_PNG,
  "ply:webp": { ...MODEL_PNG, quality: QUALITY },
  "ply:jpeg": { ...MODEL_PNG, quality: QUALITY },
  "ply:glb": NONE,
  "ply:stl": NONE,
  "ply:svg": DRAWING,
  "ply:pdf": DRAWING,
  "ply:json": NONE,
  "3mf:html": NONE,
  "3mf:png": MODEL_PNG,
  "3mf:webp": { ...MODEL_PNG, quality: QUALITY },
  "3mf:jpeg": { ...MODEL_PNG, quality: QUALITY },
  "3mf:glb": NONE,
  "3mf:stl": NONE,
  "3mf:usda": NONE,
  "3mf:usdz": { upAxis: USDZ_AXIS },
  "3mf:u3d": NONE,
  "3mf:pdf3d": { modelFormat: MODEL_FORMAT },
  "3mf:prc": NONE,
  "3mf:dxf": { z: Z },
  "3mf:svg": DRAWING,
  "3mf:pdf": DRAWING,
  "fits:png": { ...FITS_IMAGE, ...FITS_TABLE },
  "fits:webp": { ...FITS_IMAGE, ...FITS_TABLE, quality: QUALITY },
  "fits:jpeg": { ...FITS_IMAGE, ...FITS_TABLE, quality: QUALITY },
  "fits:svg": FITS_FIGURE,
  "fits:pdf": FITS_FIGURE,
  "fits:html": FITS_FIGURE,
  "fits:json": NONE,
  "dicom:png": DICOM,
  "dicom:webp": { ...DICOM, quality: QUALITY },
  "dicom:jpeg": { ...DICOM, quality: QUALITY },
  "dicom:json": NONE,
  "cdf:svg": CDF,
  "cdf:png": { ...CDF, scale: SCALE },
  "cdf:webp": { ...CDF, ...IMAGE },
  "cdf:jpeg": { ...CDF, ...IMAGE },
  "cdf:pdf": CDF,
  "cdf:html": CDF,
  "cdf:json": NONE,
  "las:html": LAS,
  "las:png": { ...MODEL_PNG, ...LAS },
  "las:webp": { ...MODEL_PNG, ...LAS, quality: QUALITY },
  "las:jpeg": { ...MODEL_PNG, ...LAS, quality: QUALITY },
  "las:glb": LAS,
  "las:json": NONE,
  "netcdf:svg": NETCDF,
  "netcdf:png": NETCDF,
  "netcdf:webp": { ...NETCDF, quality: QUALITY },
  "netcdf:jpeg": { ...NETCDF, quality: QUALITY },
  "netcdf:pdf": NETCDF,
  "netcdf:html": NETCDF,
  "netcdf:json": NONE,
  "hdf5:svg": NETCDF,
  "hdf5:png": NETCDF,
  "hdf5:webp": { ...NETCDF, quality: QUALITY },
  "hdf5:jpeg": { ...NETCDF, quality: QUALITY },
  "hdf5:pdf": NETCDF,
  "hdf5:html": NETCDF,
  "hdf5:json": NONE,
  "netcdf4:svg": NETCDF,
  "netcdf4:png": NETCDF,
  "netcdf4:webp": { ...NETCDF, quality: QUALITY },
  "netcdf4:jpeg": { ...NETCDF, quality: QUALITY },
  "netcdf4:pdf": NETCDF,
  "netcdf4:html": NETCDF,
  "netcdf4:json": NONE,
  "cad:html": NONE,
  "cad:png": MODEL_PNG,
  "cad:webp": { ...MODEL_PNG, quality: QUALITY },
  "cad:jpeg": { ...MODEL_PNG, quality: QUALITY },
  "cad:glb": NONE,
  "cad:stl": NONE,
  "cad:3mf": NONE,
  "cad:usda": NONE,
  "cad:usdz": { upAxis: USDZ_AXIS },
  "cad:u3d": NONE,
  "cad:pdf3d": { modelFormat: MODEL_FORMAT },
  "cad:prc": NONE,
  "cad:dxf": { z: Z },
  "cad:md": CAD_MD,
  "cad:mdz": CAD_MD,
  "cad:json": NONE,
  "cad:svg": DRAWING,
  "cad:pdf": DRAWING,
  "xyz:html": MOLECULE,
  "xyz:png": { ...MODEL_PNG, ...MOLECULE },
  "xyz:webp": { ...MODEL_PNG, quality: QUALITY, ...MOLECULE },
  "xyz:jpeg": { ...MODEL_PNG, quality: QUALITY, ...MOLECULE },
  "xyz:glb": MOLECULE,
  "pdb:html": PDB,
  "pdb:png": { ...MODEL_PNG, ...PDB },
  "pdb:webp": { ...MODEL_PNG, quality: QUALITY, ...PDB },
  "pdb:jpeg": { ...MODEL_PNG, quality: QUALITY, ...PDB },
  "pdb:glb": PDB,
  "cif:html": MOLECULE,
  "cif:png": { ...MODEL_PNG, ...MOLECULE },
  "cif:webp": { ...MODEL_PNG, quality: QUALITY, ...MOLECULE },
  "cif:jpeg": { ...MODEL_PNG, quality: QUALITY, ...MOLECULE },
  "cif:glb": MOLECULE,
  "xyz:json": NONE,
  "pdb:json": NONE,
  "cif:json": NONE,
  "html:png": HTML_PNG,
  "html:webp": { ...HTML_PNG, quality: QUALITY },
  "html:jpeg": { ...HTML_PNG, quality: QUALITY },
  "html:pdf": NONE,
  "html:md": HTML_MD,
  "html:mdz": HTML_MD,
  "markdown:html": MARKDOWN,
  "markdown:pdf": MARKDOWN,
  "markdown:mdz": { title: str(1, 200, "The document title. The default is the first level-one heading or Untitled.") },
  "mdz:md": NONE,
  "mdz:html": MARKDOWN,
  "mdz:pdf": MARKDOWN,
  "mdz:svg": MARKDOWN,
  "mdz:png": MARKDOWN,
  "mdz:webp": { ...MARKDOWN, quality: QUALITY },
  "mdz:jpeg": { ...MARKDOWN, quality: QUALITY },
  "mdz:json": NONE,
  "ipynb:html": NOTEBOOK,
  "ipynb:pdf": NOTEBOOK,
  "ipynb:md": NOTEBOOK_MD,
  "ipynb:mdz": NOTEBOOK_MD,
  "lean:svg": NONE,
  "lean:png": { scale: SCALE_CAPPED },
  "lean:webp": IMAGE,
  "lean:jpeg": IMAGE,
  "lean:pdf": NONE,
  "lean:html": NONE,
  "lean:md": NONE,
  "lean:mdz": NONE,
  "lean:glb": NONE,
  "lean:stl": NONE,
  "lean:3mf": NONE,
  "lean:usda": NONE,
  "lean:usdz": { upAxis: USDZ_AXIS },
  "lean:u3d": NONE,
  "lean:pdf3d": { modelFormat: MODEL_FORMAT },
  "lean:prc": NONE,
  "lean:dxf": { z: Z },
  "lean:json": NONE,
  "lean:mathml": NONE,
  "lean:lean": NONE,
  "lean:yaml": NONE,
  "lean:scng": NONE,
  "lean:model": NONE,
  "yaml:svg": NONE,
  "yaml:png": { scale: SCALE_CAPPED },
  "yaml:webp": IMAGE,
  "yaml:jpeg": IMAGE,
  "yaml:pdf": NONE,
  "yaml:html": NONE,
  "yaml:md": NONE,
  "yaml:mdz": NONE,
  "yaml:glb": NONE,
  "yaml:stl": NONE,
  "yaml:3mf": NONE,
  "yaml:usda": NONE,
  "yaml:usdz": { upAxis: USDZ_AXIS },
  "yaml:u3d": NONE,
  "yaml:pdf3d": { modelFormat: MODEL_FORMAT },
  "yaml:prc": NONE,
  "yaml:dxf": { z: Z },
  "yaml:json": NONE,
  "yaml:mathml": NONE,
  "yaml:lean": NONE,
  "yaml:yaml": NONE,
  "yaml:scng": NONE,
  "yaml:model": NONE,
  ...sourceEntries(() => NONE),
} as const satisfies Record<string, Record<string, OptionSpec>>);

/** The key of one supported pair, as `type:format`. */
export type PairKey = keyof typeof OPTION_TABLE;

type ValueOf<S> = S extends { readonly kind: "boolean" }
  ? boolean
  : S extends { readonly kind: "number" }
    ? number
    : S extends { readonly kind: "string" }
      ? string
      : S extends { readonly kind: "enum"; readonly values: readonly (infer V)[] }
        ? V
        : never;

/** The options of one pair. Each name is optional, and a value of `undefined` counts as absent. A pair with no option takes none. */
export type OptionsOf<K extends PairKey> = keyof (typeof OPTION_TABLE)[K] extends never
  ? { readonly [name: string]: never }
  : { readonly [N in keyof (typeof OPTION_TABLE)[K]]?: ValueOf<(typeof OPTION_TABLE)[K][N]> | undefined };

/** The options of the pair `T` to `F`. A pair that this release does not support keeps the open type: it rejects before its options. */
export type OptionsFor<T extends string, F extends string> = `${T}:${F}` extends PairKey ? OptionsOf<`${T}:${F}`> : RenderOptions;

/** The text of the values that an option allows, for a message and for the README. */
export function describeSpec(spec: OptionSpec): string {
  switch (spec.kind) {
    case "boolean":
      return "true or false";
    case "number":
      return describeNumber(spec);
    case "enum":
      return spec.values.length < 2 ? spec.values.join("") : `${spec.values.slice(0, -1).join(", ")} or ${spec.values[spec.values.length - 1]}`;
    case "string": {
      const { minLength, maxLength } = spec;
      if (minLength !== undefined && maxLength !== undefined) return `a string of ${minLength} to ${maxLength} characters`;
      if (minLength !== undefined) return `a string of at least ${minLength} character${minLength === 1 ? "" : "s"}`;
      if (maxLength !== undefined) return `a string of at most ${maxLength} characters`;
      return "a string";
    }
  }
}

function valueAllowed(spec: OptionSpec, value: unknown): boolean {
  switch (spec.kind) {
    case "boolean":
      return typeof value === "boolean";
    case "number":
      return inRange(value, spec);
    case "enum":
      return typeof value === "string" && spec.values.includes(value);
    case "string":
      return typeof value === "string" && value.length >= (spec.minLength ?? 0) && value.length <= (spec.maxLength ?? Number.MAX_SAFE_INTEGER);
  }
}

/**
 * Checks the options of one request against the table. A name that the pair does not list rejects with E_INPUT, also
 * when its value is undefined. A value that the option does not allow rejects with E_INPUT. A value of undefined for a
 * listed name counts as absent. The message names the option and what it allows. A pair outside the table rejects
 * with E_UNSUPPORTED.
 */
export function checkOptions(type: string, format: string, options: Record<string, unknown>): void {
  const key = `${type}:${format}`;
  if (!Object.hasOwn(OPTION_TABLE, key)) throw new RenderError("E_UNSUPPORTED", `${type} to ${format} is not a supported pair`);
  const specs = OPTION_TABLE[key as PairKey] as Record<string, OptionSpec>;
  for (const [name, value] of Object.entries(options)) {
    const spec = Object.hasOwn(specs, name) ? specs[name] : undefined;
    if (spec === undefined) {
      const names = Object.keys(specs);
      throw new RenderError("E_INPUT", `${type} to ${format} takes no option ${name}${names.length === 0 ? "" : `; the options are ${names.join(", ")}`}`);
    }
    if (value !== undefined && !valueAllowed(spec, value)) {
      throw new RenderError("E_INPUT", `option ${name} must be ${describeSpec(spec)}`);
    }
  }
}
