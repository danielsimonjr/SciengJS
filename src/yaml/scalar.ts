import { inputError, RenderError } from "../errors.ts";

type Scalar = string | number | boolean | null;
const ESCAPES: Record<string, string> = {
  "0": "\0", a: "\x07", b: "\b", t: "\t", "\t": "\t", n: "\n", v: "\v", f: "\f", r: "\r", e: "\x1b",
  " ": " ", '"': '"', "/": "/", "\\": "\\", N: "\u0085", _: "\u00a0", L: "\u2028", P: "\u2029",
};

// The scalar grammar of the YAML 1.2.2 core schema, section 10.3.2.
const INTEGER = /^(?:[+-]?[0-9]+|0o[0-7]+|0x[0-9a-fA-F]+)$/;
const FLOAT = /^[+-]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)(?:[eE][+-]?[0-9]+)?$/;
const NONFINITE = /^(?:[+-]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/;
const HEX = /^[0-9a-fA-F]+$/;
const LONE_SURROGATE = /[\ud800-\udfff]/u;

function isBlankCode(c: number): boolean {
  return c === 32 || c === 9;
}

function isFlowCode(c: number): boolean {
  return c === 44 || c === 91 || c === 93 || c === 123 || c === 125;
}

/** The implicit key grammar in YAML 1.2.2 §7.4.2 counts source characters, including quotes and escapes. */
export function fitsImplicitKey(source: string): boolean {
  return source.length <= 1024 || (source.length <= 2048 && Array.from(source).length <= 1024);
}

/** The position in one line. Flow values use the same scalar rules as block values. */
export class YamlLine {
  readonly text: string;
  readonly line: number;
  at = 0;

  constructor(text: string, line: number) {
    this.text = text;
    this.line = line;
    const len = text.length;
    let at = 0;
    while (at < len && text.charCodeAt(at) === 32) at += 1;
    this.at = at;
    if (at < len && text.charCodeAt(at) === 9) throw this.bad("a tab cannot indent a YAML value");
  }

  bad(message: string, at = this.at): RenderError {
    return inputError(this.line, message, at + 1);
  }

  unsupported(message: string, at = this.at): RenderError {
    return new RenderError("E_UNSUPPORTED", "line " + this.line + ": " + message, { line: this.line, column: at + 1 });
  }

  get ch(): string {
    return this.text[this.at]!;
  }

  skip(): void {
    const text = this.text;
    const len = text.length;
    let at = this.at;
    while (at < len) {
      const c = text.charCodeAt(at);
      if (c !== 32 && c !== 9) break;
      at += 1;
    }
    this.at = at;
  }

  /** A trailing comment needs a space after the preceding value. */
  end(): boolean {
    const text = this.text;
    const len = text.length;
    let at = this.at;
    while (at < len) {
      const c = text.charCodeAt(at);
      if (c !== 32 && c !== 9) break;
      at += 1;
    }
    this.at = at;
    if (at === len) return true;
    return text.charCodeAt(at) === 35 && (at === 0 || isBlankCode(text.charCodeAt(at - 1)));
  }

  separated(mark: string): boolean {
    const text = this.text;
    const at = this.at;
    const len = text.length;
    if (mark.length === 1) {
      if (at >= len || text.charCodeAt(at) !== mark.charCodeAt(0)) return false;
      const end = at + 1;
      return end === len || isBlankCode(text.charCodeAt(end));
    }
    const end = at + mark.length;
    return text.startsWith(mark, at) && (end === len || isBlankCode(text.charCodeAt(end)));
  }

  private escape(): string {
    const text = this.text;
    const c = text[this.at++]!;
    if (Object.hasOwn(ESCAPES, c)) return ESCAPES[c]!;
    const digits = c === "x" ? 2 : c === "u" ? 4 : c === "U" ? 8 : 0;
    const hex = text.slice(this.at, this.at + digits);
    if (hex.length !== digits || !HEX.test(hex)) throw this.bad("invalid YAML escape", this.at - 2);
    const point = Number.parseInt(hex, 16);
    if (point > 0x10ffff) throw this.bad("invalid Unicode value", this.at - 2);
    this.at += digits;
    return String.fromCodePoint(point);
  }

  private quoted(): string {
    const text = this.text;
    const len = text.length;
    const start = this.at;
    const markCode = text.charCodeAt(start);
    const isDouble = markCode === 34;
    let at = start + 1;
    // Fast path for quoted strings without escapes or doubled single quotes.
    const close = text.indexOf(isDouble ? '"' : "'", at);
    if (close < 0) throw this.bad("missing closing quote", start);
    if (!isDouble) {
      if (close + 1 >= len || text.charCodeAt(close + 1) !== 39) {
        this.at = close + 1;
        return text.slice(at, close);
      }
    } else {
      const slash = text.indexOf("\\", at);
      if (slash < 0 || slash > close) {
        this.at = close + 1;
        return text.slice(at, close);
      }
    }
    // General path with escapes or doubled single quotes.
    this.at = at;
    let value = "";
    let from = at;
    while (this.at < len) {
      const c = text.charCodeAt(this.at++);
      if (c === markCode) {
        value += text.slice(from, this.at - 1);
        if (isDouble || this.at >= len || text.charCodeAt(this.at) !== 39) {
          if (isDouble && LONE_SURROGATE.test(value)) throw this.bad("invalid Unicode in a string", start);
          return value;
        }
        value += "'";
        from = ++this.at;
      } else if (isDouble && c === 92) {
        value += text.slice(from, this.at - 1) + this.escape();
        from = this.at;
      }
    }
    throw this.bad("missing closing quote", start);
  }

  /** Reads a plain or quoted scalar and stops at the separator of this context. */
  scalar(flow: boolean): Scalar {
    const text = this.text;
    const len = text.length;
    const start = this.at;
    if (start >= len) throw this.bad("expected a YAML scalar");
    const c0 = text.charCodeAt(start);
    if (c0 === 34 || c0 === 39) return this.quoted();
    // * (42), ! (33), & (38), % (37)
    if (c0 === 42 || c0 === 33 || c0 === 38 || c0 === 37) {
      throw this.unsupported("YAML aliases, tags, anchors and directives are not supported");
    }
    const c1 = start + 1 < len ? text.charCodeAt(start + 1) : -1;
    const marker = c1 === -1 || isBlankCode(c1) || (flow && isFlowCode(c1));
    if (marker && c0 === 63) throw this.unsupported("explicit YAML keys are not supported");
    // FLOW (,[]{}), # (35), | (124), > (62), @ (64), ` (96), or marker + - (45) / : (58)
    if (
      isFlowCode(c0) ||
      c0 === 35 ||
      c0 === 124 ||
      c0 === 62 ||
      c0 === 64 ||
      c0 === 96 ||
      (marker && (c0 === 45 || c0 === 58))
    ) {
      throw this.bad("expected a YAML scalar");
    }
    let at = start;
    while (at < len) {
      const c = text.charCodeAt(at);
      if (c === 58) {
        const next = at + 1 < len ? text.charCodeAt(at + 1) : -1;
        if (next === -1 || isBlankCode(next) || (flow && isFlowCode(next))) break;
      } else if (c === 35) {
        if (at > 0 && isBlankCode(text.charCodeAt(at - 1))) break;
      } else if (flow && isFlowCode(c)) {
        break;
      }
      at += 1;
    }
    this.at = at;
    let end = at;
    while (end > start && isBlankCode(text.charCodeAt(end - 1))) end -= 1;
    const rawLen = end - start;
    // Fast scalar type checks keyed on first character and length.
    if (rawLen === 1 && c0 === 126) return null;
    if (rawLen === 4) {
      if (c0 === 116 || c0 === 84) {
        const raw = text.slice(start, end);
        if (raw === "true" || raw === "True" || raw === "TRUE") return true;
        return raw;
      }
      if (c0 === 110 || c0 === 78) {
        const raw = text.slice(start, end);
        if (raw === "null" || raw === "Null" || raw === "NULL") return null;
        return raw;
      }
    } else if (rawLen === 5 && (c0 === 102 || c0 === 70)) {
      const raw = text.slice(start, end);
      if (raw === "false" || raw === "False" || raw === "FALSE") return false;
      return raw;
    }
    // Only scalars starting with 0-9, +, -, or . can match INTEGER, FLOAT, or NONFINITE.
    if ((c0 >= 48 && c0 <= 57) || c0 === 45 || c0 === 43 || c0 === 46) {
      // Fast path for plain non-negative decimal integers up to 15 digits (always safe integers).
      if (c0 >= 48 && c0 <= 57 && rawLen <= 15) {
        let num = c0 - 48;
        let allDigits = true;
        let hasDotOrExp = false;
        for (let k = start + 1; k < end; k++) {
          const ch = text.charCodeAt(k);
          const d = ch - 48;
          if (d < 0 || d > 9) {
            allDigits = false;
            if (ch === 46 || ch === 101 || ch === 69) hasDotOrExp = true;
            break;
          }
          num = num * 10 + d;
        }
        if (allDigits) return num;
        if (hasDotOrExp) {
          const raw = text.slice(start, end);
          if (FLOAT.test(raw)) {
            const value = Number(raw);
            const underflow = value === 0 && /[1-9]/.test(raw.split(/[eE]/, 1)[0]!);
            if (underflow || !Number.isFinite(value)) throw this.unsupported("YAML number out of range", start);
            return value;
          }
          return raw;
        }
      }
      const raw = text.slice(start, end);
      const integer = INTEGER.test(raw);
      if (integer || FLOAT.test(raw) || NONFINITE.test(raw)) {
        const value = Number(raw);
        const underflow = value === 0 && !integer && /[1-9]/.test(raw.split(/[eE]/, 1)[0]!);
        if (underflow || !Number.isFinite(value) || (integer && !Number.isSafeInteger(value))) {
          throw this.unsupported("YAML number out of range", start);
        }
        return value;
      }
      return raw;
    }
    return text.slice(start, end);
  }

  /** Reject duplicate keys before reading a value, including keys that differ only in how they were quoted. */
  key(map: object, key: Scalar, at: number): string {
    if (this.at - at > 1024 && !fitsImplicitKey(this.text.slice(at, this.at))) {
      throw this.bad("implicit YAML key exceeds 1024 characters", at);
    }
    if (typeof key !== "string") throw this.unsupported("YAML keys must be strings", at);
    if (key === "__proto__" || key === "prototype" || key === "constructor" || key === "<<") {
      throw this.unsupported("unsafe YAML key or merge", at);
    }
    if (Object.hasOwn(map, key)) throw this.bad("duplicate YAML key", at);
    return key;
  }
}
