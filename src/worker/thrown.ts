/** The longest text that describeThrown returns, in characters. */
export const MAX_THROWN_TEXT = 1000;

/**
 * Describes any thrown value as a readable text. An Error gives its message (or its name when the message is empty).
 * Any other value gives its kind and its content: a string, a number, a symbol, undefined or null as they are, and an
 * object as its class name and its own fields in JSON. A field that refers back to an enclosing object reads
 * `[cycle]`, and a bigint reads as its digits. The text has at most MAX_THROWN_TEXT characters.
 */
export function describeThrown(value: unknown): string {
  return cut(describe(value));
}

function describe(value: unknown): string {
  if (value instanceof Error) return value.message !== "" ? value.message : value.name;
  if (value === null || value === undefined) return `a thrown ${String(value)}`;
  if (typeof value === "object") {
    const name = (value as { constructor?: { name?: unknown } }).constructor?.name;
    const kind = typeof name === "string" && name !== "" && name !== "Object" ? name : "object";
    return `a thrown ${kind}: ${toJson(value)}`;
  }
  if (typeof value === "symbol") return `a thrown symbol: ${value.description ?? ""}`;
  return `a thrown ${typeof value}: ${String(value)}`;
}

function toJson(value: object): string {
  const open: object[] = [];
  try {
    return JSON.stringify(value, function (this: unknown, _key: string, field: unknown) {
      // `this` is the object that holds the field. Drop the objects that are no longer on the path to it.
      while (open.length > 0 && open[open.length - 1] !== this) open.pop();
      if (typeof field === "bigint") return field.toString();
      if (typeof field === "symbol") return field.toString();
      if (typeof field === "object" && field !== null) {
        if (open.includes(field)) return "[cycle]";
        open.push(field);
      }
      return field;
    }) ?? String(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}

function cut(text: string): string {
  return text.length <= MAX_THROWN_TEXT ? text : `${text.slice(0, MAX_THROWN_TEXT - 3)}...`;
}
