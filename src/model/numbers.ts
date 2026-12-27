import { RenderError } from "../errors.ts";

/** Numeric types of a prop or an array in the first core. */
export type NumericType = "float32" | "float64" | "int64" | "uint64" | keyof typeof RANGES;

const RANGES = {
  int8: [-128, 127], uint8: [0, 255],
  int16: [-32768, 32767], uint16: [0, 65535],
  int32: [-2147483648, 2147483647], uint32: [0, 4294967295],
} as const;

function invalid(): never {
  throw Object.assign(new RenderError("E_INPUT", "invalid typed number"), { rule: "array-range" });
}

function float32(value: number): number {
  const rounded = Math.fround(value);
  if (!Number.isFinite(rounded) || (value !== 0 && rounded === 0)) invalid();
  return rounded;
}

/** Decode one wire value. Check the decimal string before any BigInt allocation. */
export function readNumber(dtype: NumericType, value: unknown): number | bigint {
  if (dtype === "int64" || dtype === "uint64") {
    const signed = dtype === "int64";
    const grammar = signed ? /^(?:0|-?[1-9]\d{0,18})$/ : /^(?:0|[1-9]\d{0,19})$/;
    if (typeof value !== "string" || !grammar.test(value)) invalid();
    const integer = BigInt(value);
    if (signed ? BigInt.asIntN(64, integer) !== integer : BigInt.asUintN(64, integer) !== integer) invalid();
    return integer;
  }
  if (dtype === "float32" || dtype === "float64") {
    if (value === "NaN" || value === "-0" || value === "Infinity" || value === "-Infinity") return Number(value);
    if (typeof value !== "number" || !Number.isFinite(value) || Object.is(value, -0)) invalid();
    return dtype === "float32" ? float32(value) : value;
  }
  if (!Object.hasOwn(RANGES, dtype)) throw new RenderError("E_UNSUPPORTED", "unknown numeric type");
  const [low, high] = RANGES[dtype];
  if (typeof value !== "number" || !Number.isInteger(value) || Object.is(value, -0) || value < low || value > high) invalid();
  return value;
}

/** Convert a typed value to the JSON scalar whose JCS text the model uses. */
export function numberValue(dtype: NumericType, value: number | bigint): number | string {
  if (dtype === "int64" || dtype === "uint64") {
    if (typeof value !== "bigint") invalid();
    const text = String(value);
    readNumber(dtype, text);
    return text;
  }
  if (typeof value !== "number") invalid();
  if (dtype !== "float32" && dtype !== "float64") {
    readNumber(dtype, value);
    return value;
  }
  if (Object.is(value, -0)) return "-0";
  if (!Number.isFinite(value)) return String(value);
  if (dtype === "float64") return value;
  const v = float32(value);
  for (let p = 1; p <= 9; p++) {
    const candidate = Number(v.toPrecision(p));
    if (Math.fround(candidate) === v) return candidate;
  }
  return invalid();
}

/** Compare two finite results at the scale of the largest absolute input. */
export function equalDerived(a: number, b: number, scale: number): boolean {
  return Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(scale) &&
    Math.abs(a - b) <= 2 ** -40 * Math.max(Math.abs(a), Math.abs(b), scale);
}

/** Compare two acyclic model values after type conversion. Key order has no effect. */
export function equal(a: unknown, b: unknown): boolean {
  const stack: unknown[] = [a, b];
  while (stack.length) {
    const right = stack.pop();
    const left = stack.pop();
    if (Object.is(left, right)) continue;
    if (!left || !right || typeof left !== "object" || typeof right !== "object") return false;
    if (Array.isArray(left) !== Array.isArray(right)) return false;
    const keys = Object.keys(left);
    if (keys.length !== Object.keys(right).length) return false;
    for (const key of keys) {
      if (!Object.hasOwn(right, key)) return false;
      stack.push((left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key]);
    }
  }
  return true;
}
