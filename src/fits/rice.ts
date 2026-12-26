import { RenderError } from "../errors.ts";

/** Rejects malformed Rice blocks before the bit cursor can leave the tile. */
function bad(): never {
  throw new RenderError("E_INPUT", "invalid FITS Rice packet");
}

/** Decodes the integer differences of one RICE_1 tile. The packet contains the first value and one difference per sample. */
export function decodeRice(input: Uint8Array, count: number, bytes: number, block: number): Int32Array {
  if (![1, 2, 4].includes(bytes) || ![16, 32].includes(block) || !Number.isInteger(count) || count < 1 || count > 16777216) bad();
  let bit = 0;
  const end = input.byteLength * 8;
  function take(n: number): number {
    if (bit + n > end) bad();
    let value = 0;
    while (n > 0) {
      const available = 8 - bit % 8;
      const used = Math.min(n, available);
      const part = (input[Math.floor(bit / 8)]! >> (available - used)) & ((1 << used) - 1);
      value = value * (1 << used) + part;
      bit += used;
      n -= used;
    }
    return value;
  }
  const bits = bytes * 8;
  const codeBits = bytes === 1 ? 3 : bytes === 2 ? 4 : 5;
  const direct = bytes === 1 ? 7 : bytes === 2 ? 15 : 26;
  let previous = take(bits);
  if (end - bit < Math.ceil(count / block) * codeBits) bad();
  const out = new Int32Array(count);
  for (let start = 0; start < count; start += block) {
    const code = take(codeBits);
    if (code > direct) bad();
    const stop = Math.min(count, start + block);
    for (let i = start; i < stop; i++) {
      let folded = 0;
      if (code === direct) folded = take(bits);
      else if (code !== 0) {
        const shift = code - 1;
        let quotient = 0;
        while (take(1) === 0) if (++quotient >= 2 ** (bits - shift)) bad();
        folded = quotient * 2 ** shift + take(shift);
      }
      const delta = (folded >>> 1) ^ -(folded & 1);
      previous = (previous + delta) | 0;
      out[i] = bytes === 1 ? previous & 255 : bytes === 2 ? (previous << 16) >> 16 : previous;
    }
  }
  if (end - bit >= 8 || take(end - bit) !== 0) bad();
  return out;
}
