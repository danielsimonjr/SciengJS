import { readFileSync } from "node:fs";

type SchemaName =
  | "graph"
  | "yaml"
  | "mdz"
  | "lean"
  | "sequence"
  | "plot"
  | "solid"
  | "tree"
  | "records"
  | "waveform"
  | "fits"
  | "cdf"
  | "las"
  | "ply"
  | "dicom"
  | "dataset"
  | "map"
  | "decision"
  | "molecule"
  | "drawing";

const SCHEMA_NAMES: readonly SchemaName[] = [
  "graph",
  "yaml",
  "mdz",
  "lean",
  "sequence",
  "plot",
  "solid",
  "tree",
  "records",
  "waveform",
  "fits",
  "cdf",
  "las",
  "ply",
  "dicom",
  "dataset",
  "map",
  "decision",
  "molecule",
  "drawing",
];

const SCHEMA_CACHE = new Map<SchemaName, Readonly<Record<string, unknown>>>();

function readSchema(name: SchemaName): Readonly<Record<string, unknown>> {
  let cached = SCHEMA_CACHE.get(name);
  if (cached === undefined) {
    const url = new URL(`./schemas/${name}.schema.json`, import.meta.url);
    cached = JSON.parse(readFileSync(url, "utf8")) as Readonly<Record<string, unknown>>;
    SCHEMA_CACHE.set(name, cached);
  }
  return cached;
}

function buildSchemas(): Readonly<Record<SchemaName, Readonly<Record<string, unknown>>>> {
  const out = {} as Record<SchemaName, Readonly<Record<string, unknown>>>;
  for (const name of SCHEMA_NAMES) {
    Object.defineProperty(out, name, {
      enumerable: true,
      configurable: false,
      get: () => readSchema(name),
    });
  }
  return Object.freeze(out);
}

/**
 * The JSON Schema (draft 2020-12) for each JSON output. PLY uses the input type as its key. Other outputs give a field `schema`. The package ships the
 * same files, as the subpaths `./schemas/<name>.schema.json`. Each schema loads lazily on first access; the object is frozen at its first level.
 */
export const STRUCTURE_SCHEMAS: Readonly<Record<SchemaName, Readonly<Record<string, unknown>>>> = buildSchemas();
