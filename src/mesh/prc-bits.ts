import { RenderError } from "../errors.ts";

/**
 * Wire values for the binary exponents -149 through 127 of single precision inputs.
 * Each code has one leading sentinel bit to preserve zeroes. Measured with the PRC
 * 8137 encoder of Asymptote by comparing +1.123456789012345 and its negative
 * times each power of two. The first differing bit is the sign after the code.
 */
export const EXPONENTS: readonly number[] = [
  8029756, 81376, 502110, 4014879, 8029757, 8029760, 1263433, 1263437, 8029761, 8029762, 8029763, 8029764,
  8029765, 8029766, 8029767, 8029768, 8029769, 8029770, 8029771, 8029772, 8029773, 8029774, 8029775, 8029776,
  8029777, 8029778, 8029779, 8029780, 8029781, 8029782, 8029783, 8029784, 8029785, 8029786, 8029787, 8029788,
  8029789, 4014895, 8029792, 8029793, 8029794, 4014898, 315861, 507866, 62760, 62761, 502111, 250932,
  1003725, 501863, 1012221, 63332, 2024441, 507867, 126967, 315862, 8029795, 8029798, 506106, 250933,
  253924, 1003736, 502107, 1015710, 1003737, 315863, 506111, 253052, 1003738, 162754, 507850, 631717,
  251052, 501870, 250936, 507851, 631719, 251054, 507854, 325516, 253932, 250937, 157928, 325510,
  63262, 253926, 63480, 31667, 31630, 31362, 31638, 9871, 5076, 15818, 4934, 7911,
  7914, 2541, 5087, 2466, 3439, 2233, 10162, 15832, 13754, 7910, 13752, 20345,
  31361, 19740, 63333, 20308, 13753, 10155, 62720, 40618, 62721, 40619, 31639, 62762,
  63482, 31379, 15814, 10173, 15871, 7934, 7917, 2232, 5080, 2539, 15691, 10163,
  1117, 7915, 2542, 1119, 1718, 990, 488, 430, 155, 246, 138, 72,
  78, 68, 76, 35, 24, 51, 59, 55, 50, 57, 58, 56,
  60, 52, 37, 278, 7906, 7908, 428, 13755, 8029799, 8029912, 8029913, 8029914,
  253054, 8029915, 8029916, 8029917, 8029918, 8029919, 8029936, 8029937, 8029938, 8029939, 8029940, 8029941,
  8029942, 8029943, 8029944, 8029945, 8029946, 8029947, 8029948, 8029949, 8029950, 8029951, 8030016, 8030017,
  8030018, 8030019, 8030020, 8030021, 8030022, 8030023, 8030024, 8030025, 8030026, 8030027, 8030028, 8030029,
  8030030, 8030031, 8030032, 8030033, 8030034, 8030035, 8030036, 8030037, 8030038, 8030039, 8030040, 39483,
  8030041, 8030042, 8030043, 8030044, 8030045, 8030046, 8030047, 8030048, 8030049, 8030050, 8030051, 8030052,
  8030053, 8030054, 8030055, 8030056, 8030057, 8030058, 8030059, 8030060, 8030061, 8030062, 8030063, 8030064,
  8030065, 8030066, 8030067, 8030068, 8030069, 8030070, 8030071, 8030072, 8030073, 8030074, 8030075, 8030076,
  8030077, 8030078, 8030079, 8030080, 8030081, 8030082, 8030083, 8030084, 8030085, 8030086, 8030087, 8030088,
  8030089, 8030090, 8030091, 8030092, 8030093, 8030094, 8030095, 8030096, 8030097, 8030098, 8030099, 8030100,
  8030101,
];

/** Writes one bounded PRC section, with the most significant bit of each field first. */
export class PrcBits {
  private data: Uint8Array;
  private offset = 0;
  private readonly scratch = new DataView(new ArrayBuffer(8));

  private readonly limit: number;

  constructor(limit: number) {
    this.limit = limit;
    this.data = new Uint8Array(Math.min(4096, limit));
  }

  /** Writes up to 22 bits. */
  bits(value: number, width: number): void {
    if (this.offset + width > this.data.length * 8) {
      if (this.offset + width > this.limit * 8) throw new RenderError("E_LIMIT", "the PRC section exceeds the byte limit", { limit: "unregistered" });
      const next = new Uint8Array(Math.min(this.limit, this.data.length * 2));
      next.set(this.data);
      this.data = next;
    }
    while (width > 0) {
      const pos = Math.floor(this.offset / 8);
      const available = 8 - (this.offset & 7);
      const take = Math.min(width, available);
      width -= take;
      this.data[pos] = this.data[pos]! | ((value >>> width) & ((1 << take) - 1)) << (available - take);
      this.offset += take;
    }
  }

  /** Writes an unsigned integer in little-endian groups with continuation flags. */
  uint(value: number): void {
    while (value !== 0) {
      this.bits(256 | (value & 255), 9);
      value >>>= 8;
    }
    this.bits(0, 1);
  }

  /** Writes a UTF-8 string with its byte count. */
  text(value: string): void {
    if (value.length > this.limit) throw new RenderError("E_LIMIT", "the PRC name exceeds the byte limit", { limit: "unregistered" });
    const bytes = new TextEncoder().encode(value);
    this.bits(bytes.length ? 1 : 0, 1);
    if (bytes.length) this.uint(bytes.length);
    for (const byte of bytes) this.bits(byte, 8);
  }

  /** Writes a double with the exponent code and literal mantissa bytes. */
  real(value: number): void {
    if (value === 0) return this.bits(1, 2);
    const v = this.scratch;
    v.setFloat64(0, value);
    const head = v.getUint16(0);
    const exponent = ((head >>> 4) & 2047) - 1023;
    const code = EXPONENTS[exponent + 149];
    if (code === undefined) throw new RenderError("E_INPUT", "PRC value outside the finite mesh range");
    this.bits(code, 31 - Math.clz32(code));
    this.bits(head >>> 15, 1);
    if ((v.getUint32(0) & 0xfffff) === 0 && v.getUint32(4) === 0) return this.bits(0, 1);
    this.bits(16 | (head & 15), 5);
    for (let i = 2; i < 8; i++) this.bits(256 | v.getUint8(i), 9);
  }

  /** Returns the section with zero padding to the next byte. */
  bytes(): Uint8Array {
    return this.data.subarray(0, Math.ceil(this.offset / 8));
  }
}
