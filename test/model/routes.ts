// P1 exposes only validation to the test worker. No public format or renderer exists here.
export const routes = [
  { entry: "model/reader.ts#readModel", input: "model", format: "validate" },
  { entry: "model/reader.ts#readModelAndDigest", input: "model", format: "validate" },
  { entry: "model/reader.ts#readModelContainer", input: "scng", format: "validate" },
] as const;

export type Route = (typeof routes)[number];

// Inventory each helper separately. A new export needs review before it can join this list.
export const helpers = Object.entries({
  arrays: ["axisScope", "checkArray", "checkAxis", "checkTable", "checkTick"],
  container: ["collectChunkUses", "readContainer", "writeContainer"],
  digest: ["modelDigest"],
  expand: ["checkExpansion", "expandUses"],
  fields: ["count", "fields", "invalid", "list", "object", "own", "text", "unsupported"],
  json: ["parseModelJson", "streamModelJson", "writeModelJson"],
  keys: ["entryKeys"],
  vocabulary: ["BASE", "CORE", "UNITS"],
  manifest: ["manifest"],
  names: ["IdScope", "axisName", "makeId", "validFixedName", "validId", "validOpenName", "validPrefix", "validVersion"],
  numbers: ["equal", "equalDerived", "numberValue", "readNumber"],
  schema: ["modelSchema", "engineChecks"],
}).flatMap(([file, names]) => names.map(name => "model/" + file + ".ts#" + name));

// Internal model output paths under test. Each pair has an isolated worker case.
export const sliceRoutes = [
  { route: "dot", format: "svg" },
  { route: "markdown", format: "html" },
  { route: "fits", format: "png" },
  { route: "gpx", format: "svg" },
  { route: "drawing", format: "svg" },
  { route: "dxf", format: "svg" },
] as const;
