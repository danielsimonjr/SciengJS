// The builders of the FITS test files. A file is a row of blocks of 2880 bytes: for each unit a header of cards of 80
// characters, then its data. Each builder writes the fixed format of the FITS standard, so the files need no download.

/** The bytes of one block of a FITS file. */
export const BLOCK = 2880;

/** One card from its raw text: blanks fill it to 80 characters. A longer text is cut. */
export function rawCard(text: string): string {
  return text.padEnd(80, " ").slice(0, 80);
}

/**
 * One value card in the fixed format. A string goes in quotes from column 11, with each quote doubled. A logical value
 * and a number end in column 30. The comment follows a slash.
 */
export function card(keyword: string, value: string | number | boolean, comment?: string): string {
  let field: string;
  if (typeof value === "string") field = `'${value.replace(/'/g, "''").padEnd(8, " ")}'`.padEnd(20, " ");
  else if (typeof value === "boolean") field = (value ? "T" : "F").padStart(20, " ");
  else field = String(value).toUpperCase().padStart(20, " ");
  return rawCard(`${keyword.padEnd(8, " ")}= ${field}${comment === undefined ? "" : ` / ${comment}`}`);
}

/** The bytes of an ASCII text. */
export function ascii(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
}

/** Joins byte arrays. */
export function join(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}

/** Fills the bytes to a whole number of blocks with the fill byte. */
export function padBlock(bytes: Uint8Array, fill: number): Uint8Array {
  const size = Math.ceil(bytes.byteLength / BLOCK) * BLOCK;
  const out = new Uint8Array(size).fill(fill);
  out.set(bytes);
  return out;
}

/** One header: the cards, the END card and blanks to the end of the block. */
export function header(cards: readonly string[]): Uint8Array {
  return padBlock(ascii([...cards, rawCard("END")].join("")), 0x20);
}

/** The data of an array in big-endian order, with no padding. BITPIX 8 is unsigned. Each other integer is signed. */
export function arrayData(bitpix: number, values: readonly number[]): Uint8Array {
  const size = Math.abs(bitpix) / 8;
  const out = new Uint8Array(values.length * size);
  const view = new DataView(out.buffer);
  values.forEach((value, i) => {
    if (bitpix === 8) view.setUint8(i, value);
    else if (bitpix === 16) view.setInt16(i * 2, value);
    else if (bitpix === 32) view.setInt32(i * 4, value);
    else if (bitpix === 64) view.setBigInt64(i * 8, BigInt(value));
    else if (bitpix === -32) view.setFloat32(i * 4, value);
    else view.setFloat64(i * 8, value);
  });
  return out;
}

/** One unit: the header, then the data filled with zero bytes to the end of its block. */
export function unit(cards: readonly string[], data: Uint8Array = new Uint8Array(0)): Uint8Array {
  return join(header(cards), padBlock(data, 0));
}

/** The first cards of a primary unit with an array. */
export function primaryCards(bitpix: number, axes: readonly number[]): string[] {
  return [card("SIMPLE", true, "file conforms to the standard"), card("BITPIX", bitpix), card("NAXIS", axes.length), ...axes.map((n, i) => card(`NAXIS${i + 1}`, n))];
}

/** The first cards of an extension. */
export function extensionCards(xtension: string, bitpix: number, axes: readonly number[], pcount = 0, gcount = 1): string[] {
  return [card("XTENSION", xtension), card("BITPIX", bitpix), card("NAXIS", axes.length), ...axes.map((n, i) => card(`NAXIS${i + 1}`, n)), card("PCOUNT", pcount), card("GCOUNT", gcount)];
}

/** A file with one primary image. The values are in the order of the file: row 1 first. */
export function imageFile(bitpix: number, axes: readonly number[], values: readonly number[], more: readonly string[] = []): Uint8Array {
  return unit([...primaryCards(bitpix, axes), ...more], arrayData(bitpix, values));
}
