import { inputError, RenderError } from "../errors.ts";

type Scalar = string | number | boolean | null;
const ESCAPES: Record<string, string> = {
  "0": "\0", a: "\x07", b: "\b", t: "\t", "\t": "\t", n: "\n", v: "\v", f: "\f", r: "\r", e: "\x1b",
  " ": " ", '"': '"', "/": "/", "\\": "\\", N: "\u0085", _: "\u00a0", L: "\u2028", P: "\u2029",
};

function blank(ch: string): boolean {
  return ch === " " || ch === "\t";
}

// The scalar grammar of the YAML 1.2.2 core schema, section 10.3.2.
const INTEGER = /^(?:[+-]?[0-9]+|0o[0-7]+|0x[0-9a-fA-F]+)$/;
const FLOAT = /^[+-]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)(?:[eE][+-]?[0-9]+)?$/;
const NONFINITE = /^(?:[+-]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/;
const FLOW = ",[]{}";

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
    while (text[this.at] === " ") this.at++;
    if (text[this.at] === "\t") throw this.bad("a tab cannot indent a YAML value");
  }

  bad(message: string, at = this.at): RenderError {
    return inputError(this.line, message, at + 1);
  }

  unsupported(message: string, at = this.at): RenderError {
    return new RenderError("E_UNSUPPORTED", "line " + this.line + ": " + message, { line: this.line, column: at + 1 });
  }

  get ch(): string {
    return this.text[this.at];
  }

  skip(): void {
    while (blank(this.ch)) this.at++;
  }

  /** A trailing comment needs a space after the preceding value. */
  end(): boolean {
    this.skip();
    return this.at === this.text.length || (this.ch === "#" && (this.at === 0 || blank(this.text[this.at - 1])));
  }

  separated(mark: string): boolean {
    const end = this.at + mark.length;
    return this.text.startsWith(mark, this.at) && (end === this.text.length || blank(this.text[end]));
  }

  private escape(): string {
    const c = this.text[this.at++];
    if (Object.hasOwn(ESCAPES, c)) return ESCAPES[c];
    const digits = c === "x" ? 2 : c === "u" ? 4 : c === "U" ? 8 : 0;
    const hex = this.text.slice(this.at, this.at + digits);
    if (hex.length !== digits || !/^[0-9a-fA-F]+$/.test(hex)) throw this.bad("invalid YAML escape", this.at - 2);
    const point = Number.parseInt(hex, 16);
    if (point > 0x10ffff) throw this.bad("invalid Unicode value", this.at - 2);
    this.at += digits;
    return String.fromCodePoint(point);
  }

  private quoted(): string {
    const start = this.at;
    const mark = this.text[this.at++];
    let value = "";
    let from = this.at;
    while (this.at < this.text.length) {
      const c = this.text[this.at++];
      if (c === mark) {
        value += this.text.slice(from, this.at - 1);
        if (mark !== "'" || this.ch !== "'") {
          if (/[\ud800-\udfff]/u.test(value)) throw this.bad("invalid Unicode in a string", start);
          return value;
        }
        value += "'";
        from = ++this.at;
      } else if (mark === '"' && c === "\\") {
        value += this.text.slice(from, this.at - 1) + this.escape();
        from = this.at;
      }
    }
    throw this.bad("missing closing quote", start);
  }

  /** Reads a plain or quoted scalar and stops at the separator of this context. */
  scalar(flow: boolean): Scalar {
    if (this.ch === '"' || this.ch === "'") return this.quoted();
    if ("*!&%".includes(this.ch)) throw this.unsupported("YAML aliases, tags, anchors and directives are not supported");
    const marker = blank(this.text[this.at + 1]) || this.at + 1 === this.text.length || (flow && FLOW.includes(this.text[this.at + 1]));
    if (marker && this.ch === "?") throw this.unsupported("explicit YAML keys are not supported");
    if (this.at >= this.text.length || FLOW.includes(this.ch) || "#|>@`".includes(this.ch) || (marker && "-:".includes(this.ch))) {
      throw this.bad("expected a YAML scalar");
    }
    const start = this.at;
    while (this.at < this.text.length) {
      if (flow && (FLOW.includes(this.ch) || (this.ch === ":" && FLOW.includes(this.text[this.at + 1])))) break;
      if (this.separated(":")) break;
      if (this.ch === "#" && blank(this.text[this.at - 1])) break;
      this.at++;
    }
    let end = this.at;
    while (end > start && blank(this.text[end - 1])) end--;
    const text = this.text.slice(start, end);
    if (/^(?:~|null|Null|NULL)$/.test(text)) return null;
    if (/^(?:true|True|TRUE)$/.test(text)) return true;
    if (/^(?:false|False|FALSE)$/.test(text)) return false;
    const integer = INTEGER.test(text);
    if (integer || FLOAT.test(text) || NONFINITE.test(text)) {
      const value = Number(text);
      const underflow = value === 0 && !integer && /[1-9]/.test(text.split(/[eE]/, 1)[0]);
      if (underflow || !Number.isFinite(value) || (integer && !Number.isSafeInteger(value))) {
        throw this.unsupported("YAML number out of range", start);
      }
      return value;
    }
    return text;
  }

  /** Reject duplicate keys before reading a value, including keys that differ only in how they were quoted. */
  key(map: object, key: Scalar, at: number): string {
    if (!fitsImplicitKey(this.text.slice(at, this.at))) throw this.bad("implicit YAML key exceeds 1024 characters", at);
    if (typeof key !== "string") throw this.unsupported("YAML keys must be strings", at);
    if (["__proto__", "prototype", "constructor", "<<"].includes(key)) throw this.unsupported("unsafe YAML key or merge", at);
    if (Object.hasOwn(map, key)) throw this.bad("duplicate YAML key", at);
    return key;
  }
}
