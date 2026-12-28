import decision from "./schemas/decision.schema.json" with { type: "json" };
import drawing from "./schemas/drawing.schema.json" with { type: "json" };
import fits from "./schemas/fits.schema.json" with { type: "json" };
import las from "./schemas/las.schema.json" with { type: "json" };
import ply from "./schemas/ply.schema.json" with { type: "json" };
import dicom from "./schemas/dicom.schema.json" with { type: "json" };
import dataset from "./schemas/dataset.schema.json" with { type: "json" };
import cdf from "./schemas/cdf.schema.json" with { type: "json" };
import map from "./schemas/map.schema.json" with { type: "json" };
import graph from "./schemas/graph.schema.json" with { type: "json" };
import mdz from "./schemas/mdz.schema.json" with { type: "json" };
import yaml from "./schemas/yaml.schema.json" with { type: "json" };
import lean from "./schemas/lean.schema.json" with { type: "json" };
import plot from "./schemas/plot.schema.json" with { type: "json" };
import sequence from "./schemas/sequence.schema.json" with { type: "json" };
import records from "./schemas/records.schema.json" with { type: "json" };
import solid from "./schemas/solid.schema.json" with { type: "json" };
import tree from "./schemas/tree.schema.json" with { type: "json" };
import waveform from "./schemas/waveform.schema.json" with { type: "json" };
import molecule from "./schemas/molecule.schema.json" with { type: "json" };

/**
 * The JSON Schema (draft 2020-12) for each JSON output. PLY uses the input type as its key. Other outputs give a field `schema`. The package ships the
 * same files, as the subpaths `./schemas/<name>.schema.json`. The object is frozen at its first level.
 */
export const STRUCTURE_SCHEMAS: Readonly<Record<"lean" | "yaml" | "mdz" | "graph" | "sequence" | "plot" | "solid" | "tree" | "records" | "waveform" | "fits" | "cdf" | "las" | "ply" | "dicom" | "dataset" | "map" | "decision" | "molecule" | "drawing", Readonly<Record<string, unknown>>>> = Object.freeze({
  graph,
  yaml,
  mdz,
  lean,
  sequence,
  plot,
  solid,
  tree,
  records,
  waveform,
  fits,
  cdf,
  las,
  ply,
  dicom,
  dataset,
  map,
  decision,
  molecule,
  drawing,
});
