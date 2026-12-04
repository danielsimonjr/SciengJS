/** The text helpers of the adapters that write DOT: the source text and the two DOT escapes. */
import { xmlSafe } from "../svg/safe.ts";

/** The text of a request. The function reads a byte source as UTF-8. */
export function sourceText(source: string | Uint8Array): string {
  return typeof source === "string" ? source : new TextDecoder().decode(source);
}

/** Escapes text for a quoted DOT string: XML-safe, with each backslash and double quote escaped. */
export function escapeDot(text: string): string {
  return xmlSafe(text).replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

/** Escapes text for a field of a DOT record label: XML-safe, with each record symbol escaped. */
export function escapeRecord(text: string): string {
  return xmlSafe(text).replace(/\\/g, "\\\\").replace(/[{}|<>"]/g, "\\$&");
}
