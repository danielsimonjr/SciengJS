import { RenderError } from "../errors.ts";
import { MAX_UNITS } from "../option-limits.ts";
import { CARD_CHARS, continueString, readCard, type FitsCard, type ReadCard } from "./cards.ts";

export { MAX_UNITS } from "../option-limits.ts";

/** The bytes of one block of a FITS file. */
export const BLOCK_BYTES = 2880;
/** The largest value of NAXIS. */
export const MAX_AXES = 999;
/** The values of BITPIX. */
export const BITPIX_VALUES: readonly number[] = [8, 16, 32, 64, -32, -64];

/** The kind of the data of a unit. */
export type FitsKind = "image" | "table" | "bintable" | "groups" | "other";

/** One header and data unit of a file. */
export interface FitsUnit {
  /** The position of the unit. The primary unit has the index 0. */
  index: number;
  kind: FitsKind;
  /** The value of EXTNAME, when the header has it as a string. */
  name?: string;
  bitpix: number;
  /** The axis lengths: NAXIS1 is first. */
  axes: number[];
  pcount: number;
  gcount: number;
  /** The position of the first data byte in the file. */
  dataOffset: number;
  /** The byte count of the data, with no padding. */
  dataBytes: number;
  /** The cards before END. */
  cards: FitsCard[];
}

/** The units of a file and the warnings of the reader. */
export interface FitsFile {
  units: FitsUnit[];
  warnings: string[];
}

/** The start of the first card of a file. */
const SIMPLE_START = "SIMPLE  =";
/** The keyword of the first card of an extension. */
const XTENSION = "XTENSION";
/** The kind of each standard extension. */
const EXTENSION_KINDS: Readonly<Record<string, FitsKind>> = { IMAGE: "image", TABLE: "table", BINTABLE: "bintable" };

/** Whether the bytes at the offset are the characters of the text. */
function startsWith(bytes: Uint8Array, offset: number, text: string): boolean {
  if (offset + text.length > bytes.byteLength) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

/** The text of a value for a message. A card with no value gives `it has no value`. */
function shown(card: FitsCard): string {
  return card.value === undefined ? "it has no value" : `it is ${JSON.stringify(card.value)}`;
}

/** The first card of the header with the keyword. */
export function findCard(cards: readonly FitsCard[], keyword: string): FitsCard | undefined {
  return cards.find((card) => card.keyword === keyword);
}

/** Whether the value is an integer that is not negative. */
function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** The header of one unit: its cards and the position of the byte after the END card. */
interface Header {
  cards: ReadCard[];
  end: number;
  /** The cards whose value has no known form. */
  unread: ReadCard[];
}

/**
 * Reads the cards of one header from the offset to the END card. A byte outside the printable ASCII range rejects
 * with E_INPUT, and so does a header with no END card before the end of the file.
 */
function readHeader(bytes: Uint8Array, offset: number, unit: number): Header {
  const cards: ReadCard[] = [];
  const unread: ReadCard[] = [];
  let previous: ReadCard | undefined;
  for (let at = offset, number = 1; ; at += CARD_CHARS, number++) {
    if (at + CARD_CHARS > bytes.byteLength) {
      throw new RenderError("E_INPUT", `unit ${unit}: the header has no END card before the end of the file`);
    }
    const where = `unit ${unit}, card ${number}`;
    let text = "";
    for (let i = 0; i < CARD_CHARS; i++) {
      const byte = bytes[at + i]!;
      if (byte < 32 || byte > 126) {
        throw new RenderError("E_INPUT", `${where}: the byte ${byte} at column ${i + 1} is not a printable ASCII character`);
      }
      text += String.fromCharCode(byte);
    }
    if (text.slice(0, 8) === "END     ") return { cards, end: at + CARD_CHARS, unread };
    if (continueString(previous, text, where)) continue;
    previous = readCard(text, where);
    cards.push(previous);
    if (previous.unread === true) unread.push(previous);
  }
}

/** The card at a position of the mandatory cards. A header that ends before it, and a card with another keyword, reject with E_INPUT. */
function mandatory(cards: readonly FitsCard[], position: number, keyword: string, unit: number): FitsCard {
  const card = cards[position];
  const where = `unit ${unit}, card ${position + 1}`;
  if (card === undefined) throw new RenderError("E_INPUT", `${where}: the card must be ${keyword}; the header ends`);
  if (card.keyword !== keyword) throw new RenderError("E_INPUT", `${where}: the card must be ${keyword}; it is ${card.keyword}`);
  return card;
}

/** The values of BITPIX, NAXIS and each NAXISn of a header, from its second card. */
function readShape(cards: readonly FitsCard[], unit: number): { bitpix: number; axes: number[] } {
  const bitpixCard = mandatory(cards, 1, "BITPIX", unit);
  if (typeof bitpixCard.value !== "number" || !BITPIX_VALUES.includes(bitpixCard.value)) {
    throw new RenderError("E_INPUT", `unit ${unit}, card 2: BITPIX must be 8, 16, 32, 64, -32 or -64; ${shown(bitpixCard)}`);
  }
  const naxisCard = mandatory(cards, 2, "NAXIS", unit);
  const naxis = naxisCard.value;
  if (!isCount(naxis) || naxis > MAX_AXES) {
    throw new RenderError("E_INPUT", `unit ${unit}, card 3: NAXIS must be an integer from 0 to ${MAX_AXES}; ${shown(naxisCard)}`);
  }
  const axes: number[] = [];
  for (let n = 1; n <= naxis; n++) {
    const axisCard = mandatory(cards, 2 + n, `NAXIS${n}`, unit);
    if (!isCount(axisCard.value)) {
      throw new RenderError("E_INPUT", `unit ${unit}, card ${3 + n}: NAXIS${n} must be an integer that is not negative; ${shown(axisCard)}`);
    }
    axes.push(axisCard.value);
  }
  return { bitpix: bitpixCard.value, axes };
}

/** The value of PCOUNT or GCOUNT, or the default when the header has no such card. */
function readCount(cards: readonly FitsCard[], keyword: string, fallback: number, unit: number): number {
  const card = findCard(cards, keyword);
  if (card === undefined) return fallback;
  if (!isCount(card.value)) throw new RenderError("E_INPUT", `unit ${unit}: ${keyword} must be an integer that is not negative; ${shown(card)}`);
  return card.value;
}

/** A product or a sum of the byte count. A result that is not a safe integer rejects with E_INPUT. */
function safe(value: number, unit: number): number {
  if (!Number.isSafeInteger(value)) throw new RenderError("E_INPUT", `unit ${unit}: the byte count of the data is not a safe integer`);
  return value;
}

/**
 * The byte count of the data of a unit: the bytes of one value, times GCOUNT, times the sum of PCOUNT and the product
 * of the axis lengths. A unit with no axis has no data. Random groups leave the first axis out of the product.
 */
function dataBytesOf(bitpix: number, axes: readonly number[], pcount: number, gcount: number, groups: boolean, unit: number): number {
  if (axes.length === 0) return 0;
  let product = 1;
  for (let i = groups ? 1 : 0; i < axes.length; i++) product = safe(product * axes[i]!, unit);
  const group = safe(pcount + product, unit);
  return safe(safe(group * gcount, unit) * (Math.abs(bitpix) / 8), unit);
}

/**
 * Checks the scaling cards of an image: BSCALE is a number that is not 0, BZERO is a number, and BLANK is an integer
 * when BITPIX is positive. A bad value rejects with E_INPUT.
 */
function checkScaling(cards: readonly FitsCard[], bitpix: number, unit: number): void {
  const bscale = findCard(cards, "BSCALE");
  if (bscale !== undefined && (typeof bscale.value !== "number" || bscale.value === 0)) {
    throw new RenderError("E_INPUT", `unit ${unit}: BSCALE must be a number that is not 0; ${shown(bscale)}`);
  }
  const bzero = findCard(cards, "BZERO");
  if (bzero !== undefined && typeof bzero.value !== "number") {
    throw new RenderError("E_INPUT", `unit ${unit}: BZERO must be a number; ${shown(bzero)}`);
  }
  const blank = findCard(cards, "BLANK");
  if (blank !== undefined && bitpix > 0 && !(typeof blank.value === "number" && Number.isInteger(blank.value))) {
    throw new RenderError("E_INPUT", `unit ${unit}: BLANK must be an integer; ${shown(blank)}`);
  }
}

/** Removes the marks of the reader from a card, so that the card holds the fields of the output only. */
function plain(card: ReadCard): FitsCard {
  delete card.unread;
  delete card.quoted;
  return card;
}

/**
 * Reads the units of a FITS file: for each unit the cards of its header, its shape and the position of its data. The
 * reader reads no data value. It checks the byte count of each data unit against the bytes that the file has left, so
 * no array of a declared size exists before the check. A fault rejects with E_INPUT, and the message names the unit.
 * A file with more than MAX_UNITS units rejects with E_LIMIT.
 */
export function readFits(bytes: Uint8Array): FitsFile {
  if (bytes.byteLength < BLOCK_BYTES) {
    throw new RenderError("E_INPUT", `a FITS file has ${BLOCK_BYTES} bytes or more; the source has ${bytes.byteLength}`);
  }
  if (!startsWith(bytes, 0, SIMPLE_START)) {
    throw new RenderError("E_INPUT", `the source is not a FITS file: the first card does not start with ${SIMPLE_START}`);
  }
  const units: FitsUnit[] = [];
  const warnings: string[] = [];
  const unread: { keyword: string; unit: number }[] = [];
  let offset = 0;
  for (;;) {
    const index = units.length;
    if (index >= MAX_UNITS) throw new RenderError("E_LIMIT", `the file has more than ${MAX_UNITS} units`, { limit: "unregistered" });
    const header = readHeader(bytes, offset, index);
    for (const card of header.unread) unread.push({ keyword: card.keyword, unit: index });
    const cards = header.cards.map(plain);
    let kind: FitsKind;
    if (index === 0) {
      const simple = cards[0]!;
      if (typeof simple.value !== "boolean") throw new RenderError("E_INPUT", "unit 0, card 1: SIMPLE must be T or F");
      if (!simple.value) throw new RenderError("E_UNSUPPORTED", "unit 0: the file does not conform to the FITS standard (SIMPLE is F)");
      kind = "image";
    } else {
      const xtension = cards[0]!;
      if (typeof xtension.value !== "string") throw new RenderError("E_INPUT", `unit ${index}, card 1: XTENSION must be a string; ${shown(xtension)}`);
      kind = EXTENSION_KINDS[xtension.value] ?? "other";
    }
    const { bitpix, axes } = readShape(cards, index);
    const groups = index === 0 && axes[0] === 0 && findCard(cards, "GROUPS")?.value === true;
    if (groups) kind = "groups";
    const counted = index > 0 || groups;
    const pcount = counted ? readCount(cards, "PCOUNT", 0, index) : 0;
    const gcount = counted ? readCount(cards, "GCOUNT", 1, index) : 1;
    const dataBytes = dataBytesOf(bitpix, axes, pcount, gcount, groups, index);
    if (kind === "image") checkScaling(cards, bitpix, index);
    const dataOffset = offset + Math.ceil((header.end - offset) / BLOCK_BYTES) * BLOCK_BYTES;
    const left = Math.max(0, bytes.byteLength - dataOffset);
    if (dataBytes > left) {
      throw new RenderError("E_INPUT", `unit ${index}: the data needs ${dataBytes} bytes; the file has ${left} bytes after the header`);
    }
    const name = findCard(cards, "EXTNAME")?.value;
    units.push({ index, kind, ...(typeof name === "string" ? { name } : {}), bitpix, axes, pcount, gcount, dataOffset, dataBytes, cards });
    offset = dataOffset + Math.ceil(dataBytes / BLOCK_BYTES) * BLOCK_BYTES;
    if (offset > bytes.byteLength) {
      warnings.push(`the last unit does not fill its last block of ${BLOCK_BYTES} bytes`);
      break;
    }
    if (offset === bytes.byteLength) break;
    if (!startsWith(bytes, offset, XTENSION)) {
      warnings.push(`${bytes.byteLength - offset} bytes after unit ${index} do not start with ${XTENSION} and are not read`);
      break;
    }
  }
  if (unread.length > 0) {
    const first = unread[0]!;
    const count = unread.length === 1 ? "1 card holds" : `${unread.length} cards hold`;
    warnings.push(`${count} a value that the reader does not know; each value stays as text (the first is ${first.keyword} of unit ${first.unit})`);
  }
  return { units, warnings };
}
