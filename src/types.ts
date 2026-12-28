import type { Diagnostic } from "./diagnostics.ts";
import type { RenderError } from "./errors.ts";
import type { OptionsFor } from "./options.ts";

/** The input types of the design. */
export const INPUT_TYPES = [
  "dot",
  "mermaid",
  "math",
  "tikz",
  "plot",
  "csv",
  "tsv",
  "jcamp",
  "smiles",
  "mol",
  "sdf",
  "sysml",
  "wavedrom",
  "vcd",
  "bpmn",
  "scxml",
  "cmmn",
  "modelica",
  "touchstone",
  "newick",
  "dmn",
  "mathml",
  "graphml",
  "gexf",
  "geojson",
  "wkt",
  "gpx",
  "dxf",
  "step",
  "iges",
  "brep",
  "stl",
  "glb",
  "obj",
  "3mf",
  "ply",
  "usda",
  "usdc",
  "usdz",
  "fits",
  "cdf",
  "las",
  "dicom",
  "netcdf",
  "hdf5",
  "netcdf4",
  "cad",
  "xyz",
  "pdb",
  "cif",
  "html",
  "markdown",
  "mdz",
  "ipynb",
  "lean",
  "yaml",
] as const;

/** One input type of the design. */
export type InputType = (typeof INPUT_TYPES)[number];

/** The model inputs defer to the table of the source that a file holds. */
export const MODEL_INPUT_TYPES = ["scng", "model"] as const;

/** A native input or a model that contains one. */
export type RenderInputType = InputType | (typeof MODEL_INPUT_TYPES)[number];

/** The output formats of the design. */
export const OUTPUT_FORMATS = ["svg", "png", "webp", "jpeg", "pdf", "html", "md", "mdz", "glb", "stl", "3mf", "usda", "usdz", "u3d", "pdf3d", "prc", "dxf", "json", "mathml", "lean", "yaml", "scng", "model"] as const;

/** One output format of the design. */
export type OutputFormat = (typeof OUTPUT_FORMATS)[number];

/** Input types whose source is bytes, not text. */
export const BINARY_INPUT_TYPES: readonly InputType[] = ["step", "iges", "brep", "stl", "glb", "3mf", "ply", "usdc", "usdz", "mdz", "fits", "cdf", "las", "dicom", "netcdf", "hdf5", "netcdf4"];

/** The open option bag of the internal request. The call `render` types the options of each pair, see `TypedRenderRequest`. */
export type RenderOptions = Record<string, unknown>;

/** One render request. The source is text, or bytes for the binary input types. */
export interface RenderRequest {
  type: RenderInputType;
  /** Text or binary DXF bytes for dxf, text for text formats, bytes for step, iges, brep, stl, glb, 3mf, ply, usdc, usdz, mdz, fits, cdf, las, dicom, netcdf, hdf5 and netcdf4. */
  source: string | Uint8Array;
  format: OutputFormat;
  options?: RenderOptions;
}

/**
 * One render request with the options typed for its pair. An option name that the pair does not take is a compile
 * error. A pair that this release does not support, and a request with a wide type, keep the open option type.
 */
export interface TypedRenderRequest<T extends RenderInputType = RenderInputType, F extends OutputFormat = OutputFormat> {
  type: T;
  /** Text or binary DXF bytes for dxf, text for text formats, bytes for step, iges, brep, stl, glb, 3mf, ply, usdc, usdz, mdz, fits, cdf, las, dicom, netcdf, hdf5 and netcdf4. */
  source: string | Uint8Array;
  format: F;
  options?: OptionsFor<T, F>;
}

/** One extracted asset, for example an image. */
export interface RenderAsset {
  name: string;
  bytes: Uint8Array;
  mime: string;
}

/** The result of one render. */
export interface RenderResult {
  bytes: Uint8Array;
  mime: string;
  /** The backend that rendered, for example "graph/viz". */
  backend: string;
  /** Each item names its source line when it has one. */
  warnings: string[];
  /** The warnings as diagnostics: one `W_STAGE` diagnostic for each text of `warnings`, in the same order. */
  diagnostics?: Diagnostic[];
  /** Extracted files, for example from an HTML to Markdown render. */
  assets?: RenderAsset[];
}

/** One check request. The call `check` reads these two fields only, so a native render request is also a check request. */
export interface CheckRequest {
  type: InputType;
  /** Text or binary DXF bytes for dxf, text for text formats, bytes for step, iges, brep, stl, glb, 3mf, ply, usdc, usdz, mdz, fits, cdf, las, dicom, netcdf, hdf5 and netcdf4. */
  source: string | Uint8Array;
}

/** The result of one check. A source with no finding gives an empty list. */
export interface CheckResult {
  diagnostics: Diagnostic[];
}

/** The settled result of one request of `renderAll`: the result of the render, or the error that rejected it. */
export type RenderSettled = { ok: true; result: RenderResult } | { ok: false; error: RenderError };

/** One route of a pair: the part of its inputs that one stage draws, with the readiness of that stage on this machine. */
export interface CapabilityRoute {
  /** `native` is the engine own layout. `browser` is a drawing of the browser stage. */
  route: "native" | "browser";
  /** The stage that the route needs. */
  stage: string;
  /** True when the stage of the route is ready on this machine. */
  ready: boolean;
  /** Why the route is not ready, when it is not. */
  reason?: string;
  /** The Mermaid header words that take the route, for example `flowchart` or `classDiagram`. */
  diagrams?: string[];
  /** The option of the request that starts the route, with its value, for example `browser` true of html to md. */
  option?: { name: string; value: boolean };
}

/** One supported pair with its stage and its readiness. */
export interface Capability {
  type: InputType;
  format: OutputFormat;
  /** The stage that the pair needs. */
  stage: string;
  /** True when the stage is ready on this machine. */
  ready: boolean;
  /** Why the pair is not ready, when it is not. */
  reason?: string;
  /** A note on the pair, for example that some inputs of the pair need another stage. */
  note?: string;
  /**
   * The routes of the pair, when its inputs do not all need the same stage: for each route, the stage that it needs and
   * its readiness. `stage` and `ready` of the pair describe the route that needs no browser. A pair with one stage
   * for every input has no routes.
   */
  routes?: CapabilityRoute[];
}
