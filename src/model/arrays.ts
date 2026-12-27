import { limitError } from "../errors.ts";
import type { ModelLimits } from "../limits.ts";
import { count, fields, invalid, list, object, text, unsupported, type Fields } from "./fields.ts";
import { validId } from "./names.ts";
import { readNumber, type NumericType } from "./numbers.ts";
import { writeModelJson } from "./json.ts";
import { UNITS } from "./vocabulary.ts";

/** A linked scope shares the ancestor maps between siblings. */
export interface Axes {
  parent?: Axes;
  sizes: Map<string, number | string>;
  symbols: Map<string, number>;
  count: number;
}

function axis(scope: Axes, name: string): number | string | undefined {
  for (let p: Axes | undefined = scope; p; p = p.parent) {
    const size = p.sizes.get(name);
    if (size !== undefined) return size;
  }
  return undefined;
}

// The same checks apply to an axis at a scope root and to a sibling declaration.
function axisLength(props: Fields, limits: ModelLimits): string | number {
  if (!validId(props.name)) invalid("invalid axis name", "invalid-axis");
  if ((props.length === undefined) === (props.symbol === undefined)) invalid("expected one axis length or symbol", "axis-conflict");
  const length = props.length ?? props.symbol;
  if (typeof length === "number" && length < 0) invalid("negative axis length", "negative-length");
  if (typeof length === "string") {
    if (!validId(length)) invalid("invalid axis symbol", "invalid-axis");
  } else if (count(length) > limits.maxArrayDim) throw limitError("maxArrayDim", "axis too long");
  if ((props.start === undefined) !== (props.step === undefined) ||
      (props.coordinates !== undefined && props.start !== undefined)) invalid("inconsistent axis coordinates");
  if (props.coordinates !== undefined) {
    const coords = fields(props.coordinates);
    const shape = list(coords.shape);
    const pair = shape.length === 2 && shape[1] === 2 && list(coords.dims)[1] === "_part" &&
      coords.dtype === "int64" && props.tick === undefined;
    if ((!pair && shape.length !== 1) || (typeof length === "number" && shape[0] !== length)) invalid("axis coordinate shape");
    if (props.tick !== undefined && coords.dtype !== "float64" && coords.dtype !== "int64") invalid("invalid time coordinates");
  }
  return length as string | number;
}

/** Check quantities and time metadata in the local unit table. */
export function checkAxis(props: Fields, limits: ModelLimits, units?: ReadonlySet<string>): void {
  const length = axisLength(props, limits);
  if (props.units !== undefined) {
    const codes = list(props.units);
    if (props.name !== "_part" || codes.length !== length) invalid("wrong count of part units", "part-count");
    if (codes.some(code => !units?.has(text(code)))) invalid("unknown part unit", "part-unit");
  }
  if (props.unit !== undefined && !units?.has(text(props.unit))) invalid("unknown axis unit");
  if (props.tick !== undefined && !units) invalid("a tick requires a unit vocabulary");
  if (props.timescale !== undefined && !["utc", "tai", "tt", "gps", "none"].includes(text(props.timescale))) invalid("unknown time scale", "invalid-timescale");
  if (props.epoch !== undefined && !/^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d:(?:[0-5]\d|60)(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(text(props.epoch))) {
    invalid("an epoch needs an explicit offset", "missing-offset");
  }
}

/** A column can add dimensions after the shared row dimension. */
export function checkTable(props: Fields | undefined, children: unknown[]): void {
  let row = props?.rowAxis;
  if (row !== undefined && !validId(row)) invalid("invalid row axis", "invalid-axis");
  let rows: number | undefined;
  for (const child of children) {
    if (!object(child) || !object(child.props) || !object(child.props.values)) continue;
    const values = child.props.values;
    const dim = list(values.dims)[0];
    const size = count(list(values.shape)[0]);
    if (!validId(dim) || (row !== undefined && row !== dim) || (rows !== undefined && rows !== size)) invalid("inconsistent table row axis");
    row = dim;
    rows = size;
  }
}

/** Adds the axes declared in a group before checking any sibling values. */
export function axisScope(children: unknown[], parent: Axes | undefined, limits: ModelLimits): Axes {
  const scope: Axes = { parent, sizes: new Map(), symbols: parent?.symbols ?? new Map(), count: parent?.count ?? 0 };
  for (const child of children) {
    if (!object(child) || child.type !== "core:axis") continue;
    const props = fields(child.props);
    if (!validId(props.name) || axis(scope, props.name) !== undefined) invalid("duplicate or invalid axis", "invalid-axis");
    if (scope.count >= limits.maxAxes) throw limitError("maxAxes", "too many axes");
    scope.sizes.set(props.name, axisLength(props, limits));
    scope.count++;
  }
  return scope;
}

/** Checks a reduced tick in the frozen unit table. */
export function checkTick(value: unknown, units: ReadonlySet<string> = UNITS): void {
  const tick = fields(value, ["unit","ratio"]);
  if (!units.has(text(tick.unit))) invalid("unknown tick unit");
  const pair = list(tick.ratio);
  let a = count(pair[0],1), b = count(pair[1],1);
  if (pair.length !== 2 || Math.max(a,b) > 0xffffffff) invalid("tick range");
  while (b) [a,b] = [b,a % b];
  if (a !== 1) invalid("tick is not reduced", "tick-unreduced");
}

const types = new Set(["int8","int16","int32","int64","uint8","uint16","uint32","uint64","float32","float64","string","bool"]);
const localNames = new Set(["xyz","rgb","corner"]);
const keys = ["dtype","shape","dims","unit","unitText","scale","offset","fill","mask","layout","values","chunks"];

function scalar(dtype: string, value: unknown): void {
  if (dtype === "string") text(value);
  else if (dtype === "bool") {
    if (typeof value !== "boolean") invalid("expected a boolean");
  } else readNumber(dtype as NumericType,value);
}

/** Checks shape and type before the container allocates or decodes a payload. */
export function checkArray(value: Fields, axes: Axes, limits: ModelLimits, binary: boolean, units: ReadonlySet<string> = UNITS): void {
  if (value.layout !== undefined && value.layout !== "dense") unsupported("array layout");
  fields(value,keys);
  const dtype = text(value.dtype);
  if (!types.has(dtype)) unsupported("array type");
  const shape = list(value.shape), dims = list(value.dims);
  if (shape.length !== dims.length) invalid("dimension count differs from rank");
  if (shape.length > 32) throw Object.assign(limitError("maxArrayRank","array rank exceeds 32"), { rule: "rank" });
  let product = 1n;
  for (let i = 0; i < shape.length; i++) {
    const size = count(shape[i]);
    if (size > limits.maxArrayDim) throw limitError("maxArrayDim","dimension too long");
    product *= BigInt(size);
    const dim = text(dims[i]);
    if (!validId(dim)) invalid("invalid dimension name", "invalid-dim");
    const declared = axis(axes,dim);
    if (declared === undefined) {
      if (!localNames.has(dim) && !/^_.+/.test(dim)) invalid("unknown dimension", "axis-resolution");
    } else if (typeof declared === "number") {
      if (size !== declared) invalid("axis length mismatch");
    } else {
      const previous = axes.symbols.get(declared);
      if (previous !== undefined && previous !== size) invalid("symbol length mismatch");
      axes.symbols.set(declared,size);
    }
  }
  if (product > BigInt(limits.maxArrayElements)) throw limitError("maxArrayElements","array has too many elements");
  const length = Number(product);
  if (value.unit !== undefined && (!units.has(text(value.unit)) || value.unitText !== undefined)) invalid("invalid array unit", "unit-override");
  if (value.unitText !== undefined) text(value.unitText);
  if (value.scale !== undefined || value.offset !== undefined) {
    if (dtype === "bool" || dtype === "string") invalid("invalid array scale or offset");
    if (value.scale !== undefined && (!Number.isFinite(value.scale) || value.scale === 0)) invalid("invalid scale");
    if (value.offset !== undefined) {
      if (dtype === "int64" || dtype === "uint64") {
        const offset = text(value.offset);
        if (/^(0|-?[1-9][0-9]{0,19})$/.test(offset)) {
          const whole = BigInt(offset);
          if (whole < -(1n << 64n) || whole > (1n << 64n)) invalid("integer offset out of range");
        } else {
          const n = Number(offset);
          if (!Number.isFinite(n) || Number.isInteger(n) || String(n) !== offset) invalid("invalid fractional offset");
        }
      } else if (!Number.isFinite(value.offset)) invalid("invalid offset");
    }
  }
  if (value.fill !== undefined) scalar(dtype,value.fill);
  if (value.chunks !== undefined && (!binary || value.values !== undefined || length === 0)) invalid("invalid chunk storage");
  if (value.values !== undefined) {
    const values = list(value.values);
    if (values.length !== length) invalid("array shape mismatch", "array-size");
    for (const item of values) scalar(dtype,item);
    if (Buffer.byteLength(writeModelJson(value)) > limits.maxInlineBytes) throw limitError("maxInlineBytes","inline array too large");
  } else if (!length) invalid("an empty array needs an empty values list");
  if (value.mask !== undefined) {
    if (binary && object(value.mask) && value.mask.chunks !== undefined) return;
    const mask = list(value.mask);
    if (mask.length !== length || mask.some(b => typeof b !== "boolean")) invalid("invalid mask", "mask-size");
  }
}
