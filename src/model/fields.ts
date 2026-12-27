import { RenderError } from "../errors.ts";

/** An object decoded from JSON. Read only own keys from open slots. */
export type Fields = Record<string, unknown>;

/** Report a structural error with its internal rule id when the corpus names one. */
export function invalid(message: string, rule?: string): never {
  throw Object.assign(new RenderError("E_INPUT", "model: " + message), { rule });
}

/** Refuses a feature that this version cannot interpret. */
export function unsupported(message: string, rule?: string): never {
  throw Object.assign(new RenderError("E_UNSUPPORTED", "model: " + message), { rule });
}

/** Recognizes a JSON object, excluding lists and null. */
export function object(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reads an object and, for a closed form, checks the allowed keys. */
export function fields(value: unknown, allowed?: readonly string[]): Fields {
  if (!object(value)) invalid("expected an object");
  if (allowed) for (const key of Object.keys(value)) if (!allowed.includes(key)) invalid("unknown field", "closed-object");
  return value;
}

/** Reads a nonnegative integer or a count with a specified lower bound. */
export function count(value: unknown, minimum = 0): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum) invalid("invalid count");
  return value;
}

/** Reads a required list or an omitted optional list. */
export function list(value: unknown, optional = false): unknown[] {
  if (optional && value === undefined) return [];
  if (!Array.isArray(value)) invalid("expected a list");
  return value;
}

/** Reads a document string. The scanner checks Unicode and byte limits. */
export function text(value: unknown): string {
  if (typeof value !== "string") invalid("expected a string");
  return value;
}

/** Returns only the own entry of a named slot. */
export function own<T>(table: Record<string,T> | undefined, key: string): T | undefined {
  return table && Object.hasOwn(table,key) ? table[key] : undefined;
}
