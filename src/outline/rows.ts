import { limitError, RenderError } from "../errors.ts";
import { parseLean } from "../lean/index.ts";
import { LIMITS } from "../limits.ts";
import type { LeanStructure, YamlStructure } from "../structure/types.ts";
import { parseYaml } from "../yaml/index.ts";

/** Parsed source shared by every writer for these two input types. */
export type Outline = LeanStructure | YamlStructure;

/** A visual row, before the writer fits text to the page. */
export interface OutlineRow {
  label: string;
  kind: string;
  depth: number;
  value: string;
}

/** Read data without drawing it. Large data exports do not use the row budget. */
export function readOutline(type: "lean" | "yaml", source: string): Outline {
  return type === "lean"
    ? { schema: type, version: 1, source: type, ...parseLean(source) }
    : { schema: type, version: 1, source: type, value: parseYaml(source) };
}

class NumberLiteral {
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
}

type Data = string | number | boolean | null | NumberLiteral | Data[] | { [key: string]: Data };

/** Keep the original digits of JSON numbers when a conversion to a JavaScript number would change them. */
export function jsonNumber(_key: string, value: unknown, context?: { source?: string }): unknown {
  if (typeof value === "number" && context?.source !== undefined && context.source !== String(value)) {
    return new NumberLiteral(context.source);
  }
  return value;
}

/** Walk collections in pre-order. Keep sequence indices and distinguish a null from the string "null". */
export function outlineRows(doc: Outline | { schema: "json"; value: Data; warnings: string[] }): OutlineRow[] {
  const rows: OutlineRow[] = [];
  const max = LIMITS.maxOutlineRows.default;
  function add(label: string, kind: string, depth: number, value: string): void {
    if (rows.length >= max) throw limitError("maxOutlineRows", `the outline exceeds ${max} rows`);
    rows.push({ label, kind, depth, value });
  }
  function visit(label: string, data: Data, depth: number): void {
    if (data === null || typeof data !== "object") {
      add(label, data === null ? "null" : typeof data, depth, String(data));
    } else if (data instanceof NumberLiteral) {
      add(label, "number", depth, data.text);
    } else if (Array.isArray(data)) {
      add(label, "sequence", depth, `${data.length} items`);
      data.forEach((item, i) => visit(`[${i}]`, item, depth + 1));
    } else {
      const keys = Object.keys(data);
      add(label, "map", depth, `${keys.length} keys`);
      for (const key of keys) visit(key, data[key], depth + 1);
    }
  }
  if (doc.schema === "json") {
    // A preview can stop at the row limit. Native YAML and Lean exports still require every row.
    try {
      visit("Document", doc.value, 0);
    } catch (error) {
      if (!(error instanceof RenderError) || error.limit !== "maxOutlineRows") throw error;
      doc.warnings.push(`The JSON preview shows only the first ${max} rows.`);
    }
  } else if (doc.schema === "yaml") visit("Document", doc.value, 0);
  else {
    for (const name of doc.imports) add(name, "import", 0, "");
    for (const { kind, name, line } of doc.declarations) add(name, kind, 0, `Line ${line}`);
  }
  return rows;
}
