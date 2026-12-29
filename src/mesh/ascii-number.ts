/**
 * Fast exact decimal float parsers for ASCII mesh formats (OBJ, STL, PLY).
 * Matches `/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/` in a single scan and uses Clinger's fast path
 * (exact 53-bit integer mantissa <= 15 digits and exact power of ten 10^0..10^22) for bit-identical IEEE 754 results
 * with zero substring allocation on the common path, falling back to `Number(...)` for longer significands or larger exponents.
 */

const POW10: readonly number[] = [
  1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10,
  1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22,
];

/**
 * Parses a decimal number from `src.slice(start, end)` without allocating on the common path.
 * Returns `NaN` if the slice does not match the strict decimal float grammar.
 */
export function parseStringFloat(src: string, start: number, end: number): number {
  if (start >= end) return NaN;
  let i = start;
  let neg = false;
  let c = src.charCodeAt(i);
  if (c === 0x2d) {
    neg = true;
    i++;
  } else if (c === 0x2b) {
    i++;
  }
  if (i >= end) return NaN;

  let mantissa = 0;
  let sigDigits = 0;
  let intDigits = 0;
  let fracDigits = 0;
  let expAdjust = 0;

  while (i < end) {
    const d = src.charCodeAt(i) - 0x30;
    if (d < 0 || d > 9) break;
    intDigits++;
    if (d !== 0 || sigDigits > 0) {
      if (sigDigits < 15) mantissa = mantissa * 10 + d;
      else expAdjust++;
      sigDigits++;
    }
    i++;
  }

  if (i < end && src.charCodeAt(i) === 0x2e) {
    i++;
    while (i < end) {
      const d = src.charCodeAt(i) - 0x30;
      if (d < 0 || d > 9) break;
      fracDigits++;
      if (d !== 0 || sigDigits > 0) {
        if (sigDigits < 15) {
          mantissa = mantissa * 10 + d;
          expAdjust--;
        }
        sigDigits++;
      } else {
        expAdjust--;
      }
      i++;
    }
  }

  if (intDigits === 0 && fracDigits === 0) return NaN;

  let exp = 0;
  if (i < end) {
    c = src.charCodeAt(i);
    if (c !== 0x65 && c !== 0x45) return NaN;
    i++;
    let expNeg = false;
    if (i < end) {
      c = src.charCodeAt(i);
      if (c === 0x2d) {
        expNeg = true;
        i++;
      } else if (c === 0x2b) {
        i++;
      }
    }
    let expDigits = 0;
    while (i < end) {
      const d = src.charCodeAt(i) - 0x30;
      if (d < 0 || d > 9) return NaN;
      if (exp < 10000) exp = exp * 10 + d;
      expDigits++;
      i++;
    }
    if (expDigits === 0) return NaN;
    if (expNeg) exp = -exp;
  }

  if (mantissa === 0) return neg ? -0 : 0;

  const totalExp = exp + expAdjust;
  if (sigDigits <= 15 && totalExp >= -22 && totalExp <= 22) {
    const value = totalExp >= 0 ? mantissa * POW10[totalExp]! : mantissa / POW10[-totalExp]!;
    return neg ? -value : value;
  }
  return Number(src.slice(start, end));
}

/**
 * Parses a decimal number from `bytes[start..end)` without allocating on the common path.
 * Returns `NaN` if the slice does not match the strict decimal float grammar.
 */
export function parseAsciiFloat(bytes: Uint8Array, start: number, end: number): number {
  if (start >= end) return NaN;
  let i = start;
  let neg = false;
  let b = bytes[i]!;
  if (b === 0x2d) {
    neg = true;
    i++;
  } else if (b === 0x2b) {
    i++;
  }
  if (i >= end) return NaN;

  let mantissa = 0;
  let sigDigits = 0;
  let intDigits = 0;
  let fracDigits = 0;
  let expAdjust = 0;

  while (i < end) {
    const d = bytes[i]! - 0x30;
    if (d < 0 || d > 9) break;
    intDigits++;
    if (d !== 0 || sigDigits > 0) {
      if (sigDigits < 15) mantissa = mantissa * 10 + d;
      else expAdjust++;
      sigDigits++;
    }
    i++;
  }

  if (i < end && bytes[i] === 0x2e) {
    i++;
    while (i < end) {
      const d = bytes[i]! - 0x30;
      if (d < 0 || d > 9) break;
      fracDigits++;
      if (d !== 0 || sigDigits > 0) {
        if (sigDigits < 15) {
          mantissa = mantissa * 10 + d;
          expAdjust--;
        }
        sigDigits++;
      } else {
        expAdjust--;
      }
      i++;
    }
  }

  if (intDigits === 0 && fracDigits === 0) return NaN;

  let exp = 0;
  if (i < end) {
    b = bytes[i]!;
    if (b !== 0x65 && b !== 0x45) return NaN;
    i++;
    let expNeg = false;
    if (i < end) {
      b = bytes[i]!;
      if (b === 0x2d) {
        expNeg = true;
        i++;
      } else if (b === 0x2b) {
        i++;
      }
    }
    let expDigits = 0;
    while (i < end) {
      const d = bytes[i]! - 0x30;
      if (d < 0 || d > 9) return NaN;
      if (exp < 10000) exp = exp * 10 + d;
      expDigits++;
      i++;
    }
    if (expDigits === 0) return NaN;
    if (expNeg) exp = -exp;
  }

  if (mantissa === 0) return neg ? -0 : 0;

  const totalExp = exp + expAdjust;
  if (sigDigits <= 15 && totalExp >= -22 && totalExp <= 22) {
    const value = totalExp >= 0 ? mantissa * POW10[totalExp]! : mantissa / POW10[-totalExp]!;
    return neg ? -value : value;
  }
  let text = "";
  for (let k = start; k < end; k++) text += String.fromCharCode(bytes[k]!);
  return Number(text);
}
