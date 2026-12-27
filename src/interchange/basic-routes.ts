import { findPair } from "../pairs.ts";
import { INPUT_TYPES, OUTPUT_FORMATS, type InputType, type OutputFormat } from "../types.ts";
import type { SourceFormat } from "./files.ts";

/** Output formats shared by all stored sources in either model representation. */
export const MODEL_BASIC_FORMATS = Object.freeze(["svg", "png", "webp", "jpeg", "pdf", "html", "json"] as const);

/** One of the seven output formats of a model source file. */
export type ModelBasicFormat = typeof MODEL_BASIC_FORMATS[number];

/** The usual route of a stored file. A native pair can have further routes of its own. */
export interface ModelBasicRoute {
  type: SourceFormat;
  format: ModelBasicFormat;
  via: "native" | "markdown" | "source" | "json" | "media" | "document" | "binary" | "svg" | "png";
}

/** True for types with a native reader outside the model file API. */
export function isNativeSource(type: SourceFormat): type is InputType {
  return (INPUT_TYPES as readonly string[]).includes(type);
}

/** True if a source file can use the basic output writers. */
export function isBasicFormat(format: OutputFormat): format is ModelBasicFormat {
  return (MODEL_BASIC_FORMATS as readonly string[]).includes(format);
}

/** Prefer native pairs. A source with no data writer can always give a source record. */
export function basicVia(type: SourceFormat, format: ModelBasicFormat): ModelBasicRoute["via"] {
  if (isNativeSource(type) && findPair(type, format)) return "native";
  if (type === "json") return "json";
  if (format === "json") return "source";
  switch (type) {
    case "md": return findPair("markdown", format) ? "markdown" : "document";
    case "html": case "markdown": case "ipynb": return "document";
    case "svg": case "png": case "jpeg": case "webp": return "media";
    case "pdf": case "pdf3d": case "prc": case "u3d": return "binary";
    default: return findPair(type, "svg") ? "svg" : "png";
  }
}

/** List the basic routes for both .scng and .scng.json, independent of the installed stages. */
export function modelBasicRoutes(): ModelBasicRoute[] {
  const types = new Set([...INPUT_TYPES, ...OUTPUT_FORMATS]);
  const rows: ModelBasicRoute[] = [];
  for (const type of types) {
    if (type === "scng" || type === "model") continue;
    for (const format of MODEL_BASIC_FORMATS) rows.push({ type, format, via: basicVia(type, format) });
  }
  return rows;
}
