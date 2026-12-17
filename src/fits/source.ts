import { RenderError } from "../errors.ts";

/** The bytes of a fits source. A text source rejects with E_INTERNAL, because the public call accepts bytes only. */
export function fitsBytes(source: string | Uint8Array): Uint8Array {
  if (typeof source === "string") throw new RenderError("E_INTERNAL", "the fits stage got a text source");
  return source;
}
