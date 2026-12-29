import { RenderError } from "../errors.ts";

/**
 * Rejects each value that is not a finite number with E_INPUT. The message names the output format, the list of values
 * and the position of the first bad value. With float32, a number that a single-precision float cannot hold (it
 * becomes Infinity) is also bad. Each writer of the mesh stage calls this function before it writes a byte, so that
 * no output holds NaN, Infinity or a JSON null in place of a number.
 */
export function assertFinite(format: string, what: string, values: ArrayLike<number>, float32 = false): void {
  const len = values.length;
  if (float32 && !(values instanceof Float32Array)) {
    for (let i = 0; i < len; i++) {
      const value = values[i]!;
      if (!Number.isFinite(Math.fround(value))) {
        throw new RenderError(
          "E_INPUT",
          `the ${format} output cannot hold ${what}[${i}] = ${value}: each value must be a finite single-precision number`,
        );
      }
    }
    return;
  }
  for (let i = 0; i < len; i++) {
    const value = values[i]!;
    if (!Number.isFinite(value)) {
      throw new RenderError(
        "E_INPUT",
        `the ${format} output cannot hold ${what}[${i}] = ${value}: each value must be a finite ${float32 ? "single-precision " : ""}number`,
      );
    }
  }
}
