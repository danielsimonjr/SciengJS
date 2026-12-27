import { inflateSync } from "node:zlib";
import { limitError, RenderError } from "../errors.ts";

/** The binary preview readers accept the encodings of the SciengJS writers only. */
export function check(condition: unknown, message = "invalid or unsupported binary preview data"): asserts condition {
  if (!condition) throw new RenderError("E_INPUT", message);
}

/** Bound intermediate storage as well as the final document. */
export function checkSize(bytes: number, budget: number): void {
  if (bytes > budget) throw limitError("maxMemoryMb", "binary preview exceeds the memory limit");
}

/** Read a single fully consumed zlib stream, with a cap even for a very large worker. */
export function inflate(bytes: Uint8Array, budget: number): Uint8Array {
  checkSize(1, budget);
  try {
    const result = inflateSync(bytes, { maxOutputLength: Math.min(budget, 64 * 1024 * 1024), info: true }) as unknown as {
      buffer: Uint8Array; engine: { bytesWritten: number };
    };
    check(result.engine.bytesWritten === bytes.length);
    return result.buffer;
  } catch (error) {
    if (error instanceof RangeError || (error as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") {
      throw limitError("maxMemoryMb", "binary preview exceeds the decompression budget");
    }
    throw new RenderError("E_INPUT", "invalid compressed binary preview data");
  }
}
