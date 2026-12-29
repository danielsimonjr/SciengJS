import { RenderError } from "../errors.ts";
import { MAX_FRAMES } from "../option-limits.ts";
import { STRUCTURE_VERSION, type DicomStructure } from "../structure/types.ts";

export { MAX_FRAMES } from "../option-limits.ts";

/** Transfer syntaxes of Part 10 images that the reader accepts. */
const SYNTAX = ["1.2.840.10008.1.2", "1.2.840.10008.1.2.1", "1.2.840.10008.1.2.2", "1.2.840.10008.1.2.5"] as const;
const LONG = new Set(["OB", "OD", "OF", "OL", "OV", "OW", "SQ", "SV", "UC", "UN", "UR", "UT", "UV"]);
const SHORT = new Set(["AE", "AS", "AT", "CS", "DA", "DS", "DT", "FD", "FL", "IS", "LO", "LT", "PN", "SH", "SL", "SS", "ST", "TM", "UI", "UL", "US"]);
const ITEM = 0xfffee000;
const ITEM_END = 0xfffee00d;
const SEQUENCE_END = 0xfffee0dd;
const UNDEFINED = 0xffffffff;
const PIXELS = 0x7fe00010;

/** The tag numbers and value representations needed for the preview. */
const VR = new Map<number, string>([
  [0x00280002, "US"], [0x00280004, "CS"], [0x00280006, "US"], [0x00280008, "IS"],
  [0x00280010, "US"], [0x00280011, "US"], [0x00280100, "US"], [0x00280101, "US"],
  [0x00280102, "US"], [0x00280103, "US"], [0x00281050, "DS"], [0x00281051, "DS"],
  [0x00281052, "DS"], [0x00281053, "DS"], [0x00281056, "CS"],
]);

/** All messages describe a category. They contain no value from the file. */
function invalid(field: string): never {
  throw new RenderError("E_INPUT", "invalid DICOM " + field);
}

function limit(): never {
  throw new RenderError("E_LIMIT", "DICOM file exceeds an image or element limit", { limit: "unregistered" });
}

function unsupported(): never {
  throw new RenderError("E_UNSUPPORTED", "unsupported DICOM syntax or image format");
}

interface Element {
  tag: number;
  vr: string;
  start: number;
  length: number;
}

/** Reads a Part 10 byte slice. Only selected top-level fields enter the table. */
class Reader {
  readonly data: DataView;
  readonly bytes: Uint8Array;
  readonly values = new Map<number, string | number>();
  readonly fragments: Uint8Array[] = [];
  native?: Uint8Array;
  count = 0;
  little = true;
  implicit = false;
  rle = false;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  tag(p: number): number {
    return this.data.getUint16(p, this.little) * 65536 + this.data.getUint16(p + 2, this.little);
  }

  /** Checks the header and the span of an element against its containing item or sequence. */
  element(p: number, end: number): Element {
    if (++this.count > 100000) limit();
    if (p + 8 > end) invalid("element header");
    const tag = this.tag(p);
    let vr = "";
    let start = p + 8;
    let length: number;
    if (this.implicit || tag >>> 16 === 0xfffe) {
      length = this.data.getUint32(p + 4, this.little);
    } else {
      vr = String.fromCharCode(this.bytes[p + 4]!, this.bytes[p + 5]!);
      if (LONG.has(vr)) {
        start += 4;
        if (start > end || this.data.getUint16(p + 6)) invalid("long element header");
        length = this.data.getUint32(p + 8, this.little);
      } else {
        if (!SHORT.has(vr)) invalid("value representation");
        length = this.data.getUint16(p + 6, this.little);
      }
    }
    if (length !== UNDEFINED && (length % 2 || start + length > end)) invalid("element length");
    return { tag, vr, start, length };
  }

  text(e: Element): string {
    if (e.length > 1024) invalid("text length");
    return String.fromCharCode(...this.bytes.subarray(e.start, e.start + e.length)).replace(/\0$/, "").trim();
  }

  /** The file meta information always uses explicit VR and little endian. */
  meta(): { syntax: typeof SYNTAX[number]; start: number } {
    const end = this.bytes.length;
    if (end < 132 || this.data.getUint32(128) !== 0x4449434d) invalid("preamble");
    let p = 132;
    let syntax: typeof SYNTAX[number] | undefined;
    while (p + 4 <= end && this.data.getUint16(p, true) === 2) {
      const e = this.element(p, end);
      if (e.length === UNDEFINED) invalid("file meta information");
      if (e.tag === 0x00020010) {
        if (syntax || e.vr !== "UI" || e.length > 64) invalid("transfer syntax");
        const value = this.text(e);
        syntax = SYNTAX.find(uid => uid === value);
        if (!syntax) unsupported();
      }
      if (e.tag === 0x00020002 && this.text(e) === "1.2.840.10008.1.3.10") unsupported();
      p = e.start + e.length;
    }
    if (!syntax) invalid("transfer syntax");
    this.implicit = syntax === SYNTAX[0];
    this.little = syntax !== SYNTAX[2];
    this.rle = syntax === SYNTAX[3];
    return { syntax, start: p };
  }

  /** Checks the basic offset table and collects one compressed slice per frame. */
  encapsulated(start: number, end: number): number {
    const table = this.element(start, end);
    if (table.tag !== ITEM || table.length % 4 || table.length > 4 * MAX_FRAMES) invalid("offset table");
    const first = table.start + table.length;
    let p = first;
    while (p < end) {
      const e = this.element(p, end);
      const index = this.fragments.length;
      if (e.tag === SEQUENCE_END) {
        if (e.length || (table.length && table.length !== index * 4)) invalid("frame table size");
        return e.start;
      }
      if (index >= MAX_FRAMES) limit();
      if (e.tag !== ITEM || e.length === UNDEFINED || e.length < 64) invalid("RLE fragment");
      if (table.length && (index * 4 >= table.length || this.data.getUint32(table.start + index * 4, true) !== p - first)) invalid("frame offset");
      p = e.start + e.length;
      this.fragments.push(this.bytes.subarray(e.start, p));
    }
    return invalid("sequence delimiter");
  }

  /** Reads nested datasets and sequences. A delimiter must match the open container. */
  scan(p: number, end: number, depth = 0, sequence = false, delimiter = 0): number {
    if (depth > 32) limit();
    while (p < end) {
      const e = this.element(p, end);
      const { tag, start, length, vr } = e;
      const indefinite = length === UNDEFINED;
      const next = indefinite ? end : start + length;
      if (delimiter && tag === delimiter) {
        if (length) invalid("delimiter");
        return start;
      }
      if (sequence) {
        if (tag !== ITEM) invalid("sequence item");
        p = this.scan(start, next, depth + 1, false, indefinite ? ITEM_END : 0);
      } else if (tag >>> 16 === 0xfffe) {
        invalid("unexpected delimiter");
      } else if (tag === PIXELS && depth === 0) {
        if (this.native || this.fragments.length || (vr && vr !== "OB" && vr !== "OW") || indefinite !== this.rle) invalid("pixel data");
        if (this.rle) p = this.encapsulated(start, end);
        else {
          this.native = this.bytes.subarray(start, next);
          p = next;
        }
      } else if (depth === 0 && VR.has(tag)) {
        if (this.values.has(tag) || indefinite || (vr && vr !== VR.get(tag))) invalid("image tag");
        if (VR.get(tag) === "US") {
          if (length !== 2) invalid("short integer");
          this.values.set(tag, this.data.getUint16(start, this.little));
        } else this.values.set(tag, this.text(e));
        p = next;
      } else if (vr === "SQ" || indefinite || (this.implicit && length >= 8 && this.tag(start) === ITEM)) {
        if (indefinite && vr && vr !== "SQ" && vr !== "UN" && tag !== PIXELS) invalid("undefined length");
        if (tag === PIXELS) unsupported();
        p = this.scan(start, next, depth + 1, true, indefinite ? SEQUENCE_END : 0);
      } else p = next;
    }
    if (delimiter) invalid("missing delimiter");
    return p;
  }

  number(tag: number, fallback?: number): number {
    const value = this.values.get(tag);
    if (value === undefined) return fallback ?? invalid("missing image tag");
    if (typeof value === "number") return value;
    const first = value.split("\\")[0]!.trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(first) || !Number.isFinite(Number(first))) invalid("number");
    return Number(first);
  }
}

/** The small set of header fields and pixel slices needed for a preview. */
export interface DicomImage {
  header: DicomStructure;
  little: boolean;
  native?: Uint8Array;
  fragments: Uint8Array[];
  slope: number;
  intercept: number;
  center?: number;
  width?: number;
}

/** Validates one RLE frame. With an output buffer it writes the little endian interleaved samples. */
function unpack(bytes: Uint8Array, pixels: number, size: number, channels: number, out?: Uint8Array): void {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = size * channels;
  if (d.getUint32(0, true) !== count || d.getUint32(4, true) !== 64) invalid("RLE header");
  for (let i = 0; i < count; i++) {
    let p = d.getUint32(4 + i * 4, true);
    const end = i + 1 < count ? d.getUint32(8 + i * 4, true) : bytes.length;
    if (p >= end || end > bytes.length || (p & 1)) invalid("RLE segment offset");
    const channel = Math.floor(i / size) * size + size - 1 - (i % size);
    let written = 0;
    while (p < end) {
      const code = d.getInt8(p++);
      if (code === -128) continue;
      if (written === pixels && p === end && code === 0) break;
      const run = code < 0 ? 1 - code : code + 1;
      const length = code < 0 ? 1 : run;
      if (p + length > end || written + run > pixels) invalid("RLE run length");
      if (out) {
        for (let j = 0; j < run; j++) out[(written + j) * count + channel] = bytes[p + (code < 0 ? 0 : j)]!;
      }
      p += length;
      written += run;
    }
    if (written !== pixels) invalid("RLE sample count");
  }
}

/** Reads the metadata and validates all pixel spans without allocating decoded image data. */
export function readDicom(source: Uint8Array | string): DicomImage {
  if (!(source instanceof Uint8Array)) invalid("source, expected bytes");
  const r = new Reader(source);
  const { start, syntax } = r.meta();
  r.scan(start, source.length);
  const rows = r.number(0x00280010);
  const columns = r.number(0x00280011);
  const samplesPerPixel = r.number(0x00280002);
  const frames = r.number(0x00280008, 1);
  const photometric = r.values.get(0x00280004);
  const bitsAllocated = r.number(0x00280100);
  const bitsStored = r.number(0x00280101);
  const pixelRepresentation = r.number(0x00280103);
  if (!rows || !columns || !Number.isInteger(frames) || frames < 1) invalid("dimensions");
  if (frames > MAX_FRAMES) limit();
  if (bitsAllocated !== 8 && bitsAllocated !== 16) unsupported();
  if (!bitsStored || bitsStored > bitsAllocated || r.number(0x00280102) !== bitsStored - 1 || pixelRepresentation > 1) invalid("stored bits");
  const planarConfiguration = samplesPerPixel === 3 ? r.number(0x00280006) : undefined;
  if (photometric === "RGB") {
    if (samplesPerPixel !== 3 || bitsStored !== 8 || bitsAllocated !== 8 || pixelRepresentation || planarConfiguration! > 1) unsupported();
  } else if ((photometric !== "MONOCHROME1" && photometric !== "MONOCHROME2") || samplesPerPixel !== 1) unsupported();
  const pixels = rows * columns;
  const size = bitsAllocated / 8;
  const total = pixels * size * samplesPerPixel * frames;
  if (total > 64 * 1048576) limit();
  if (r.rle) {
    if (r.fragments.length !== frames) invalid("RLE frame count");
    for (const fragment of r.fragments) unpack(fragment, pixels, size, samplesPerPixel);
  } else if (!r.native || r.native.length !== total + (total % 2)) invalid("pixel length");
  const slope = r.number(0x00281053, 1);
  const intercept = r.number(0x00281052, 0);
  const center = r.values.has(0x00281050) ? r.number(0x00281050) : undefined;
  const width = r.values.has(0x00281051) ? r.number(0x00281051) : undefined;
  if (!slope || !Number.isFinite(Math.abs(slope) * 65536 + Math.abs(intercept))) invalid("rescale");
  if ((width === undefined) !== (center === undefined) || (width !== undefined && width < 1)) invalid("window");
  if (r.values.has(0x00281056) && r.values.get(0x00281056) !== "LINEAR") unsupported();
  const header: DicomStructure = {
    schema: "dicom", version: STRUCTURE_VERSION, source: "dicom", transferSyntax: syntax, rows, columns, frames,
    photometric, samplesPerPixel, bitsAllocated, bitsStored, pixelRepresentation, planarConfiguration,
  };
  return { header, little: r.little, native: r.native, fragments: r.fragments, slope, intercept, center, width };
}

/** Selects one frame and converts its samples to RGB or grey bytes for the PNG writer. */
export function imagePixels(image: DicomImage, options: Record<string, unknown>, memoryMb: number): Uint8Array {
  const h = image.header;
  const { frame = 1, windowCenter, windowWidth } = options;
  if (typeof frame !== "number" || !Number.isInteger(frame) || frame < 1 || frame > h.frames) invalid("frame");
  if (windowCenter !== undefined || windowWidth !== undefined) {
    if (h.samplesPerPixel !== 1 || typeof windowCenter !== "number" || !Number.isFinite(windowCenter)
      || typeof windowWidth !== "number" || !Number.isFinite(windowWidth) || windowWidth < 1) invalid("window options");
  }
  const n = h.rows * h.columns;
  if (n * 32 > memoryMb * 1048576) throw new RenderError("E_LIMIT", "DICOM image exceeds the memory limit", { limit: "maxMemoryMb" });
  const size = h.bitsAllocated / 8;
  const count = n * size * h.samplesPerPixel;
  let data: Uint8Array;
  if (image.native) data = image.native.subarray((frame - 1) * count, frame * count);
  else {
    data = new Uint8Array(count);
    unpack(image.fragments[frame - 1]!, n, size, h.samplesPerPixel, data);
  }
  if (h.samplesPerPixel === 3) {
    if (!image.native || !h.planarConfiguration) return data;
    const rgb = new Uint8Array(count);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = data[i + c * n]!;
    return rgb;
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const out = new Uint8Array(n);
  const range = 2 ** h.bitsStored;
  const center = typeof windowCenter === "number" ? windowCenter : image.center;
  const width = typeof windowWidth === "number" ? windowWidth : image.width;
  for (let i = 0; i < n; i++) {
    const raw = size === 1 ? data[i]! : view.getUint16(i * 2, image.little);
    const stored = raw & (range - 1);
    const value = h.pixelRepresentation && stored >= range / 2 ? stored - range : stored;
    let level: number;
    if (center === undefined || width === undefined) {
      level = (value + (h.pixelRepresentation ? range / 2 : 0)) / (range - 1);
      if (image.slope < 0) level = 1 - level;
    } else {
      const scaled = value * image.slope + image.intercept;
      level = width === 1 ? Number(scaled > center - 0.5) : (scaled - (center - 0.5)) / (width - 1) + 0.5;
    }
    const grey = Math.round(255 * Math.max(0, Math.min(1, level)));
    out[i] = h.photometric === "MONOCHROME1" ? 255 - grey : grey;
  }
  return out;
}
