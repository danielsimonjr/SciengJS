import { inputError, limitError, RenderError } from "../errors.ts";
import { LIMITS, modelLimits, type ModelLimits } from "../limits.ts";

interface Key {
  name: string;
  line: number;
}

function checkKeys(keys: Key[]): void {
  const len = keys.length;
  if (len <= 1) return;
  if (len === 2) {
    const a = keys[0]!;
    const b = keys[1]!;
    if (a.name === b.name) throw inputError(b.line, "duplicate JSON key");
    return;
  }
  let i = 1;
  while (i < len && keys[i - 1]!.name < keys[i]!.name) i++;
  if (i >= len) return;
  keys.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.line - b.line));
  let duplicate = Infinity;
  for (let j = 1; j < len; j++) {
    if (keys[j]!.name === keys[j - 1]!.name) duplicate = Math.min(duplicate, keys[j]!.line);
  }
  if (duplicate !== Infinity) throw inputError(duplicate, "duplicate JSON key");
}

const LONE = /[\uD800-\uDFFF]/u;

type Path = (string | number)[];
type Order = { path: Path; keys: string[] };

function isHexCode(c: number): boolean {
  return (c >= 48 && c <= 57) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);
}

function hexVal(c: number): number {
  return c <= 57 ? c - 48 : c <= 70 ? c - 55 : c - 87;
}

/** Check each token and each transition before the native parse. */
function scan(text: string, limits: ModelLimits, orders?: Order[]): void {
  const len = text.length;
  const maxStringBytes = limits.maxStringBytes;
  const maxJsonValues = limits.maxJsonValues;
  const maxJsonDepth = LIMITS.maxJsonDepth.default;
  const indices: number[] = [];
  const stack: (Key[] | null)[] = [];
  let i = 0;
  let line = 1;
  let count = 0;

  function bad(): never {
    throw inputError(line, "invalid model JSON");
  }

  function space(): void {
    while (i < len) {
      const c = text.charCodeAt(i);
      if (c === 32 || c === 9 || c === 13) {
        i++;
      } else if (c === 10) {
        line++;
        i++;
      } else {
        break;
      }
    }
  }

  function readEscapeChar(): string {
    if (i >= len) bad();
    const esc = text.charCodeAt(i++);
    switch (esc) {
      case 34: return '"';
      case 92: return "\\";
      case 47: return "/";
      case 98: return "\b";
      case 102: return "\f";
      case 110: return "\n";
      case 114: return "\r";
      case 116: return "\t";
      case 117: {
        if (i + 4 > len) bad();
        const h0 = text.charCodeAt(i);
        const h1 = text.charCodeAt(i + 1);
        const h2 = text.charCodeAt(i + 2);
        const h3 = text.charCodeAt(i + 3);
        if (!isHexCode(h0) || !isHexCode(h1) || !isHexCode(h2) || !isHexCode(h3)) bad();
        i += 4;
        return String.fromCharCode((hexVal(h0) << 12) | (hexVal(h1) << 8) | (hexVal(h2) << 4) | hexVal(h3));
      }
      default:
        return bad();
    }
  }

  /** Reads and decodes a JSON string (used for object keys where decoded text is needed). */
  function readString(): string {
    if (i >= len || text.charCodeAt(i++) !== 34 /* " */) bad();
    let start = i;
    let result = "";
    let hasEscape = false;
    let ascii = true;
    while (i < len) {
      const c = text.charCodeAt(i++);
      if (c === 34 /* " */) {
        const end = i - 1;
        const out = hasEscape ? result + text.slice(start, end) : text.slice(start, end);
        if (!ascii && LONE.test(out)) bad();
        if (ascii) {
          if (out.length > maxStringBytes) throw limitError("maxStringBytes", "JSON string too long", { line });
        } else if (out.length * 3 > maxStringBytes && Buffer.byteLength(out) > maxStringBytes) {
          throw limitError("maxStringBytes", "JSON string too long", { line });
        }
        return out;
      }
      if (c < 32) bad();
      if (c >= 128) ascii = false;
      if (c !== 92 /* \ */) continue;
      if (!hasEscape) {
        result = text.slice(start, i - 1);
        hasEscape = true;
      } else {
        result += text.slice(start, i - 1);
      }
      const decoded = readEscapeChar();
      if (decoded.charCodeAt(0) >= 128) ascii = false;
      result += decoded;
      start = i;
    }
    return bad();
  }

  /** Validates a JSON string value without slicing on the common pure-ASCII, escape-free fast path. */
  function skipString(): void {
    i++; // consume opening '"'
    const start = i;
    let ascii = true;
    while (i < len) {
      const c = text.charCodeAt(i++);
      if (c === 34 /* " */) {
        const rawLen = i - 1 - start;
        if (ascii) {
          if (rawLen > maxStringBytes) throw limitError("maxStringBytes", "JSON string too long", { line });
          return;
        }
        const slice = text.slice(start, i - 1);
        if (LONE.test(slice)) bad();
        if (rawLen * 3 > maxStringBytes && Buffer.byteLength(slice) > maxStringBytes) {
          throw limitError("maxStringBytes", "JSON string too long", { line });
        }
        return;
      }
      if (c < 32) bad();
      if (c >= 128) ascii = false;
      if (c === 92 /* \ */) {
        // Fall back to full decode from opening quote so surrogate pairs across escapes are validated identically.
        i = start - 1;
        readString();
        return;
      }
    }
    bad();
  }

  function key(keys: Key[]): void {
    keys.push({ name: readString(), line });
    space();
    if (i >= len || text.charCodeAt(i++) !== 58 /* : */) bad();
    space();
  }

  function literal(): void {
    if (i >= len) bad();
    const first = text.charCodeAt(i);
    if (first === 34 /* " */) {
      skipString();
      return;
    }
    if (first === 116 /* t */) {
      if (text.startsWith("true", i)) {
        i += 4;
        return;
      }
      bad();
    }
    if (first === 102 /* f */) {
      if (text.startsWith("false", i)) {
        i += 5;
        return;
      }
      bad();
    }
    if (first === 110 /* n */) {
      if (text.startsWith("null", i)) {
        i += 4;
        return;
      }
      bad();
    }
    // Single unsigned digit fast path.
    if (first >= 48 && first <= 57) {
      const next = text.charCodeAt(i + 1);
      if (next === 44 /* , */ || next === 93 /* ] */ || next === 125 /* } */) {
        i++;
        return;
      }
    }
    // JSON number grammar: -?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?
    const start = i;
    let c = first;
    if (c === 45 /* - */) {
      i++;
      if (i >= len) bad();
      c = text.charCodeAt(i);
    }
    let hasNonZeroMantissa = false;
    if (c === 48 /* 0 */) {
      i++;
    } else if (c >= 49 && c <= 57) {
      hasNonZeroMantissa = true;
      i++;
      while (i < len) {
        const d = text.charCodeAt(i);
        if (d >= 48 && d <= 57) i++;
        else break;
      }
    } else {
      bad();
    }
    if (i < len && text.charCodeAt(i) === 46 /* . */) {
      i++;
      const fracStart = i;
      while (i < len) {
        const d = text.charCodeAt(i);
        if (d >= 48 && d <= 57) {
          if (d !== 48) hasNonZeroMantissa = true;
          i++;
        } else {
          break;
        }
      }
      if (i === fracStart) bad();
    }
    if (i < len) {
      const e = text.charCodeAt(i);
      if (e === 101 /* e */ || e === 69 /* E */) {
        i++;
        if (i < len) {
          const sign = text.charCodeAt(i);
          if (sign === 43 || sign === 45) i++;
        }
        const expStart = i;
        while (i < len) {
          const d = text.charCodeAt(i);
          if (d >= 48 && d <= 57) i++;
          else break;
        }
        if (i === expStart) bad();
      }
    }
    const value = Number(text.slice(start, i));
    if (!Number.isFinite(value) || Object.is(value, -0) || (value === 0 && hasNonZeroMantissa)) bad();
  }

  space();
  for (;;) {
    if (++count > maxJsonValues) throw limitError("maxJsonValues", "too many JSON values", { line });
    const open = i < len ? text.charCodeAt(i) : -1;
    if (open === 123 /* { */ || open === 91 /* [ */) {
      if (stack.length >= maxJsonDepth) throw limitError("maxJsonDepth", "too many JSON levels", { line });
      i++;
      space();
      const closeCode = open === 123 ? 125 : 93;
      if (i < len && text.charCodeAt(i) === closeCode) {
        i++;
      } else {
        const keys: Key[] | null = open === 123 ? [] : null;
        if (orders && !keys) indices[stack.length] = 0;
        stack.push(keys);
        if (keys) key(keys);
        continue;
      }
    } else {
      literal();
    }

    // A complete value can close any number of enclosing objects and arrays.
    for (;;) {
      space();
      if (stack.length === 0) {
        if (i !== len) bad();
        return;
      }
      const keys = stack[stack.length - 1]!;
      if (i >= len) bad();
      const next = text.charCodeAt(i++);
      if (next === 44 /* , */) {
        space();
        if (keys) key(keys);
        else if (orders) indices[stack.length - 1]!++;
        break;
      }
      if (next !== (keys ? 125 : 93)) bad();
      if (keys) {
        checkKeys(keys);
        // The duplicate check already sorted these names. Save just the wide
        // maps for a digest made before the caller can mutate the parsed tree.
        if (orders && keys.length >= 65536) {
          const path = stack.slice(0, -1).map((parent, idx) => (parent ? parent[parent.length - 1]!.name : indices[idx]!));
          orders.push({ path, keys: keys.map((k) => k.name) });
        }
      }
      stack.pop();
    }
  }
}

/** Read model text or a UTF-8 region before document checks.
 * The optional index is valid only until the caller can edit the tree.
 */
export function parseModelJson(source: string | Uint8Array, overrides?: Partial<ModelLimits>, index?: WeakMap<object, string[]>): unknown {
  const limits = modelLimits(overrides);
  const bytes = typeof source === "string" ? Buffer.byteLength(source) : source.byteLength;
  if (bytes > limits.maxModelBytes) throw limitError("maxModelBytes", "model JSON too large");
  let text: string;
  try {
    text = typeof source === "string" ? source : new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(source);
  } catch {
    throw new RenderError("E_INPUT", "invalid model UTF-8");
  }
  const orders: Order[] | undefined = index ? [] : undefined;
  scan(text, limits, orders);
  try {
    const parsed = JSON.parse(text);
    if (orders && index) {
      for (const { path, keys } of orders) {
        let item = parsed;
        for (const name of path) item = item[name];
        index.set(item, keys);
      }
    }
    return parsed;
  } catch {
    throw new RenderError("E_INPUT", "invalid model JSON");
  }
}

interface Frame {
  value: object;
  keys: string[] | null;
  length: number;
  next: number;
}

function quote(text: string): string {
  const len = text.length;
  for (let i = 0; i < len; i++) {
    const c = text.charCodeAt(i);
    if (c < 32 || c === 34 || c === 92 || (c >= 0xd800 && c <= 0xdfff)) {
      if (LONE.test(text)) throw new RenderError("E_INPUT", "lone surrogate in model text");
      return JSON.stringify(text);
    }
  }
  return '"' + text + '"';
}

function sortedKeys(value: object): string[] {
  const keys = Object.keys(value);
  const len = keys.length;
  if (len <= 1) return keys;
  if (len === 2) {
    if (keys[0]! > keys[1]!) {
      const tmp = keys[0]!;
      keys[0] = keys[1]!;
      keys[1] = tmp;
    }
    return keys;
  }
  for (let i = 1; i < len; i++) {
    if (keys[i - 1]! > keys[i]!) {
      keys.sort();
      return keys;
    }
  }
  return keys;
}

/** Write wire values after type conversion. JCS orders keys by UTF-16 code units. */
export function writeModelJson(value: unknown, pretty = false): string {
  const out: string[] = [];
  streamModelJson(value, (chunk) => out.push(chunk), pretty);
  return out.length === 1 ? out[0]! : out.join("");
}

/** Emit canonical text in buffered chunks, with an optional digest projection. */
export function streamModelJson(
  value: unknown,
  emit: (chunk: string) => void,
  pretty = false,
  project?: (value: object) => unknown,
  index?: WeakMap<object, string[]>,
): void {
  const stack: Frame[] = [];
  const active = new Set<object>();
  const comma = pretty ? ", " : ",";
  const colon = pretty ? ": " : ":";
  const quoteColon = pretty ? '": ' : '":';
  let buf = "";

  for (;;) {
    if (project && value && typeof value === "object") value = project(value);
    if (typeof value === "string") {
      buf += quote(value);
    } else if (typeof value === "number") {
      if (!Number.isFinite(value) || Object.is(value, -0)) throw new RenderError("E_INPUT", "invalid model wire value");
      buf += String(value);
    } else if (value === null || typeof value === "boolean") {
      buf += String(value);
    } else if (value && typeof value === "object" && !active.has(value)) {
      active.add(value);
      const keys = Array.isArray(value) ? null : (index?.get(value) ?? sortedKeys(value));
      const length = keys ? keys.length : (value as unknown[]).length;
      stack.push({ value, keys, length, next: 0 });
      buf += keys ? "{" : "[";
    } else {
      throw new RenderError("E_INPUT", "invalid model wire value");
    }

    if (buf.length >= 8192) {
      emit(buf);
      buf = "";
    }

    while (stack.length) {
      const frame = stack[stack.length - 1]!;
      if (frame.next < frame.length) {
        if (frame.next > 0) buf += comma;
        if (frame.keys) {
          const key = frame.keys[frame.next++]!;
          // Numeric names are common in large maps. Read an array index
          // directly only if the text survives a round trip without a change.
          const c0 = key.charCodeAt(0);
          if (c0 >= 48 && c0 <= 57 && key.length <= 10) {
            const n = Number(key);
            if (n >= 0 && n < 0xffffffff && Number.isInteger(n) && String(n) === key) {
              buf += '"' + key + quoteColon;
              value = (frame.value as Record<number, unknown>)[n];
              break;
            }
          }
          buf += quote(key) + colon;
          value = (frame.value as Record<string, unknown>)[key];
        } else {
          value = (frame.value as unknown[])[frame.next++];
          if (pretty && typeof value === "object") buf += "\n";
        }
        break;
      }
      buf += frame.keys ? "}" : "]";
      active.delete(frame.value);
      stack.pop();
    }
    if (stack.length === 0) {
      if (buf.length > 0) emit(buf);
      return;
    }
  }
}
