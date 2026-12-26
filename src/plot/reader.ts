import { addFault, addWarning } from "../diagnostics.ts";
import { RenderError } from "../errors.ts";

// Table-driven reader for the Plotly JSON subset. Each allowed key is a dotted
// path relative to its object and maps to a type spec. A key outside the
// tables rejects with its full path, or is dropped with a warning in lenient mode.
type SpecTable = Map<string, string>;

const SHAPES_SPEC = "shapes";
const ENUM_PREFIX = "enum:";
// The first axis of a letter is xaxis or yaxis; the others count from 2 with no leading zero.
// Plotly also takes xaxis1 as the first axis; this reader rejects it, so one axis has one name.
const AXIS_KEY_PATTERN = /^(x|y)axis([2-9]|[1-9]\d+)?$/;
const AXIS_ID_PATTERN = /^[xy]([2-9]|[1-9]\d+)?$/;
// The only tickformat is ".Nf": N fixed decimals, 0 to 20.
const TICKFORMAT_PATTERN = /^\.(\d|1\d|20)f$/;
const TOP_LEVEL_KEYS = ["data", "layout"];

const TRACE_SPECS: SpecTable = new Map<string, string>([
  ["type", "enum:scatter"],
  ["mode", "enum:lines|markers|lines+markers|markers+text|text"],
  ["x", "numberArray"],
  ["y", "numberArray"],
  ["name", "string"],
  ["text", "stringOrStringArray"],
  [
    "textposition",
    "enum:top left|top center|top right|middle left|middle center|middle right|bottom left|bottom center|bottom right",
  ],
  ["line.color", "string"],
  ["line.width", "number"],
  ["line.dash", "enum:solid|dot|dash|longdash|dashdot"],
  ["marker.size", "number"],
  ["marker.color", "string"],
  ["marker.symbol", "enum:circle|square|diamond|cross|x|triangle-up"],
  ["xaxis", "axisId:x"],
  ["yaxis", "axisId:y"],
  ["showlegend", "boolean"],
]);

const LAYOUT_SPECS: SpecTable = new Map<string, string>([
  ["title.text", "string"],
  ["width", "positiveNumber"],
  ["height", "positiveNumber"],
  ["paper_bgcolor", "string"],
  ["plot_bgcolor", "string"],
  ["font.color", "string"],
  ["font.size", "number"],
  ["showlegend", "boolean"],
  ["grid.rows", "int"],
  ["grid.columns", "int"],
  ["grid.pattern", "enum:independent|coupled"],
  ["shapes", SHAPES_SPEC],
]);

const AXIS_SPECS: SpecTable = new Map<string, string>([
  ["type", "enum:linear|log|date"],
  ["title.text", "string"],
  ["range", "pair"],
  ["dtick", "positiveNumber"],
  ["tickformat", "tickformat"],
  ["gridcolor", "string"],
  ["zeroline", "boolean"],
  ["zerolinecolor", "string"],
  ["matches", "axisId"],
]);

const SHAPE_SPECS: SpecTable = new Map<string, string>([
  ["type", "enum:line|rect"],
  ["xref", "string"],
  ["yref", "string"],
  ["x0", "number"],
  ["x1", "number"],
  ["y0", "number"],
  ["y1", "number"],
  ["line.color", "string"],
  ["line.width", "number"],
  ["fillcolor", "string"],
]);

function inputError(message: string): RenderError {
  return new RenderError("E_INPUT", message);
}

/** The lenient flag, the warnings and the faults that one read of a figure shares. */
interface ReadContext {
  readonly lenient: boolean;
  readonly warnings: string[];
  /** The faults of a check. When the list is present, the reader adds each fault to it and continues. A render has no list. */
  readonly faults: string[] | undefined;
}

/** Reports one fault of the figure. A check adds its message to the list of faults. A render throws it. */
function report(ctx: ReadContext, message: string): void {
  if (ctx.faults === undefined) throw inputError(message);
  addFault(ctx.faults, message);
}

/** Reports a key that the subset does not hold. With lenient, the reader records a warning. A check does not set lenient. */
function unknownKey(ctx: ReadContext, message: string): void {
  if (ctx.lenient) addWarning(ctx.warnings, message);
  else report(ctx, message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function validateValue(value: unknown, spec: string, path: string): void {
  switch (spec) {
    case "string":
      if (typeof value !== "string") throw inputError(`${path} must be a string`);
      return;
    case "number":
      if (!isNumber(value)) throw inputError(`${path} must be a number`);
      return;
    case "positiveNumber":
      if (!isNumber(value) || value <= 0) throw inputError(`${path} must be a number above zero`);
      return;
    case "tickformat":
      if (typeof value !== "string" || !TICKFORMAT_PATTERN.test(value)) {
        throw inputError(`${path} must be ".Nf" with N from 0 to 20 (got ${String(value)})`);
      }
      return;
    case "axisId":
      if (typeof value !== "string" || !AXIS_ID_PATTERN.test(value)) {
        throw inputError(`${path} must be an axis id such as x, y or x2 (got ${String(value)})`);
      }
      return;
    case "axisId:x":
    case "axisId:y":
      if (typeof value !== "string" || !AXIS_ID_PATTERN.test(value) || value[0] !== spec.slice(-1)) {
        throw inputError(`${path} must be an axis id such as ${spec.slice(-1)} or ${spec.slice(-1)}2 (got ${String(value)})`);
      }
      return;
    case "boolean":
      if (typeof value !== "boolean") throw inputError(`${path} must be a boolean`);
      return;
    case "int":
      if (!isNumber(value) || !Number.isInteger(value) || value <= 0) {
        throw inputError(`${path} must be a positive integer`);
      }
      return;
    case "numberArray":
      if (!Array.isArray(value)) throw inputError(`${path} must be an array of numbers`);
      for (let index = 0; index < value.length; index += 1) {
        if (!isNumber(value[index])) throw inputError(`${path}[${index}] must be a finite number`);
      }
      return;
    case "stringOrStringArray":
      if (typeof value === "string") return;
      if (!Array.isArray(value) || !value.every((entry) => typeof entry === "string")) {
        throw inputError(`${path} must be a string or an array of strings`);
      }
      return;
    case "pair":
      if (!Array.isArray(value) || value.length !== 2 || !value.every(isNumber)) {
        throw inputError(`${path} must be an array of exactly two numbers`);
      }
      return;
    default:
      if (spec.startsWith(ENUM_PREFIX)) {
        const allowed = spec.slice(ENUM_PREFIX.length).split("|");
        if (typeof value !== "string" || !allowed.includes(value)) {
          throw inputError(`${path} must be one of ${allowed.join(", ")}`);
        }
        return;
      }
      throw inputError(`${path} has unsupported validation spec`);
  }
}

/** Validates and copies one object level. Dotted spec keys group into child levels. */
function readLevel(
  source: Record<string, unknown>,
  path: string,
  specs: SpecTable,
  ctx: ReadContext,
): Record<string, unknown> {
  const leafSpecs = new Map<string, string>();
  const childSpecs = new Map<string, SpecTable>();
  for (const [dottedKey, spec] of specs) {
    const separator = dottedKey.indexOf(".");
    if (separator >= 0) {
      const head = dottedKey.slice(0, separator);
      let child = childSpecs.get(head);
      if (child === undefined) {
        child = new Map<string, string>();
        childSpecs.set(head, child);
      }
      child.set(dottedKey.slice(separator + 1), spec);
    } else {
      leafSpecs.set(dottedKey, spec);
    }
  }

  const result: Record<string, unknown> = {};
  for (const key of Object.keys(source)) {
    const value: unknown = source[key];
    const keyPath = `${path}.${key}`;
    const leafSpec = leafSpecs.get(key);
    if (leafSpec !== undefined) {
      if (leafSpec === SHAPES_SPEC) {
        result[key] = readShapes(value, keyPath, ctx);
      } else {
        checkValue(value, leafSpec, keyPath, ctx);
        result[key] = value;
      }
      continue;
    }
    const childSpec = childSpecs.get(key);
    if (childSpec !== undefined) {
      if (!isRecord(value)) report(ctx, `${keyPath} must be an object`);
      else result[key] = readLevel(value, keyPath, childSpec, ctx);
      continue;
    }
    unknownKey(ctx, `unknown plot figure key ${keyPath}`);
  }
  return result;
}

/** Validates one value. A render throws on a bad value. A check adds the message of the fault to its list. */
function checkValue(value: unknown, spec: string, path: string, ctx: ReadContext): void {
  try {
    validateValue(value, spec, path);
  } catch (error) {
    if (ctx.faults === undefined || !(error instanceof RenderError)) throw error;
    addFault(ctx.faults, error.message);
  }
}

function readShapes(value: unknown, path: string, ctx: ReadContext): Array<Record<string, unknown>> {
  const shapes: Array<Record<string, unknown>> = [];
  if (!Array.isArray(value)) {
    report(ctx, `${path} must be an array of shape objects`);
    return shapes;
  }
  for (let index = 0; index < value.length; index += 1) {
    const element: unknown = value[index];
    const elementPath = `${path}[${index}]`;
    if (!isRecord(element)) report(ctx, `${elementPath} must be an object`);
    else shapes.push(readLevel(element, elementPath, SHAPE_SPECS, ctx));
  }
  return shapes;
}

/** Adds the axis key set for each layout key named like an axis (xaxis, yaxis2, ...). */
function buildLayoutSpecs(layout: Record<string, unknown>): SpecTable {
  const specs: SpecTable = new Map<string, string>(LAYOUT_SPECS);
  for (const key of Object.keys(layout)) {
    if (!AXIS_KEY_PATTERN.test(key)) continue;
    for (const [subKey, subSpec] of AXIS_SPECS) specs.set(`${key}.${subKey}`, subSpec);
  }
  return specs;
}

/**
 * Reads a Plotly figure subset from JSON text or a parsed object. Rejects with E_INPUT and the key path. With a list
 * `faults`, the reader adds the message of each fault of a key or a value to the list and continues. It still throws
 * when the text is not JSON, and when the figure, its data or its layout has the wrong kind. A figure that the reader
 * returns with a fault in the list can hold a bad value, so the caller must not draw it.
 */
export function readPlotFigure(
  input: unknown,
  options?: { lenient?: boolean; faults?: string[] },
): {
  figure: { data: Array<Record<string, unknown>>; layout: Record<string, unknown> };
  warnings: string[];
} {
  const warnings: string[] = [];
  const ctx: ReadContext = { lenient: options?.lenient === true, warnings, faults: options?.faults };

  let parsed: unknown = input;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw inputError(`plot figure is not valid JSON text: ${detail}`);
    }
  }
  if (!isRecord(parsed)) throw inputError('plot figure must be an object with "data" and "layout" keys');
  if (!Array.isArray(parsed.data)) throw inputError('plot figure "data" must be an array of traces');
  for (const key of Object.keys(parsed)) {
    if (TOP_LEVEL_KEYS.includes(key)) continue;
    unknownKey(ctx, `unknown plot figure key ${key}: a figure holds only data and layout`);
  }
  const layoutSource: unknown = parsed.layout;
  if (layoutSource !== undefined && layoutSource !== null && !isRecord(layoutSource)) {
    throw inputError('plot figure "layout" must be an object');
  }

  const rawTraces = parsed.data as unknown[];
  const data: Array<Record<string, unknown>> = [];
  for (let index = 0; index < rawTraces.length; index += 1) {
    const trace: unknown = rawTraces[index];
    if (!isRecord(trace)) report(ctx, `data[${index}] must be an object`);
    else data.push(readLevel(trace, `data[${index}]`, TRACE_SPECS, ctx));
  }

  const layoutRoot: Record<string, unknown> = isRecord(layoutSource) ? layoutSource : {};
  const layout = readLevel(layoutRoot, "layout", buildLayoutSpecs(layoutRoot), ctx);
  return { figure: { data, layout }, warnings };
}
