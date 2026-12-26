import { inputError, limitError, RenderError } from "../errors.ts";
import { LIMITS, modelLimits, type ModelLimits } from "../limits.ts";

interface Key {
  name: string;
  line: number;
}

function checkKeys(keys: Key[]): void {
  let i = 1;
  while (i < keys.length && keys[i - 1].name < keys[i].name) i++;
  if (i >= keys.length) return;
  keys.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.line - b.line);
  let duplicate = Infinity;
  for (let j = 1; j < keys.length; j++) {
    if (keys[j].name === keys[j - 1].name) duplicate = Math.min(duplicate, keys[j].line);
  }
  if (duplicate !== Infinity) throw inputError(duplicate, "duplicate JSON key");
}

const ESCAPES = '"\\/bfnrt';
const DECODED = '"\\/\b\f\n\r\t';
const LONE = /[\uD800-\uDFFF]/u;

/** Check each token and each transition before the native parse. */
function scan(text: string, limits: ModelLimits): void {
  const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  const stack: (Key[] | null)[] = [];
  let i = 0;
  let line = 1;
  let count = 0;

  function bad(): never {
    throw inputError(line, "invalid model JSON");
  }

  function space(): void {
    while (i < text.length) {
      const c = text.charCodeAt(i);
      if (c === 10) line++;
      else if (c !== 32 && c !== 9 && c !== 13) break;
      i++;
    }
  }

  function string(): string {
    if (text[i++] !== '"') bad();
    let start = i;
    let result = "";
    let ascii = true;
    while (i < text.length) {
      const c = text.charCodeAt(i++);
      if (c < 32) bad();
      if (c >= 128) ascii = false;
      if (c === 34) {
        result += text.slice(start, i - 1);
        if (!ascii && LONE.test(result)) bad();
        if (result.length * 3 > limits.maxStringBytes && Buffer.byteLength(result) > limits.maxStringBytes) {
          throw limitError("maxStringBytes", "JSON string too long", { line });
        }
        return result;
      }
      if (c !== 92) continue;
      result += text.slice(start, i - 1);
      const escape = text[i++];
      if (escape === "u") {
        ascii = false;
        const hex = text.slice(i, i + 4);
        if (!/^[\da-fA-F]{4}$/.test(hex)) bad();
        result += String.fromCharCode(parseInt(hex, 16));
        i += 4;
      } else {
        const index = ESCAPES.indexOf(escape);
        if (index < 0) bad();
        result += DECODED[index];
      }
      start = i;
    }
    return bad();
  }

  function key(keys: Key[]): void {
    keys.push({ name: string(), line });
    space();
    if (text[i++] !== ":") bad();
    space();
  }

  function literal(): void {
    if (text[i] === '"') {
      string();
      return;
    }
    const first = text.charCodeAt(i);
    // A single unsigned digit has no rounding or exponent cases. The
    // enclosing state still requires a delimiter or the end of the text.
    if (first >= 48 && first <= 57) {
      const after = text[i + 1];
      if (after === "," || after === "]" || after === "}") {
        i++;
        return;
      }
    }
    for (const word of ["true", "false", "null"]) {
      if (text.startsWith(word, i)) {
        i += word.length;
        return;
      }
    }
    number.lastIndex = i;
    const token = number.exec(text)?.[0];
    if (!token) bad();
    const value = Number(token);
    if (!Number.isFinite(value) || Object.is(value, -0) || (value === 0 && /[1-9]/.test(token.split(/[eE]/, 1)[0]))) bad();
    i += token.length;
  }

  space();
  for (;;) {
    if (++count > limits.maxJsonValues) throw limitError("maxJsonValues", "too many JSON values", { line });
    const open = text[i];
    if (open === "{" || open === "[") {
      if (stack.length >= LIMITS.maxJsonDepth.default) throw limitError("maxJsonDepth", "too many JSON levels", { line });
      i++;
      space();
      if (text[i] === (open === "{" ? "}" : "]")) i++;
      else {
        const keys: Key[] | null = open === "{" ? [] : null;
        stack.push(keys);
        if (keys) key(keys);
        continue;
      }
    } else literal();

    // A complete value can close any number of enclosing objects and arrays.
    for (;;) {
      space();
      if (!stack.length) {
        if (i !== text.length) bad();
        return;
      }
      const keys = stack[stack.length - 1];
      const next = text[i++];
      if (next === ",") {
        space();
        if (keys) key(keys);
        break;
      }
      if (next !== (keys ? "}" : "]")) bad();
      if (keys) checkKeys(keys);
      stack.pop();
    }
  }
}

/** Read a JSON value from model text or a UTF-8 region. The document check follows this step. */
export function parseModelJson(source: string | Uint8Array, overrides?: Partial<ModelLimits>): unknown {
  const limits = modelLimits(overrides);
  const bytes = typeof source === "string" ? Buffer.byteLength(source) : source.byteLength;
  if (bytes > limits.maxModelBytes) throw limitError("maxModelBytes", "model JSON too large");
  let text: string;
  try {
    text = typeof source === "string" ? source : new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(source);
  } catch {
    throw new RenderError("E_INPUT", "invalid model UTF-8");
  }
  scan(text, limits);
  try {
    return JSON.parse(text);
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
  if (!/["\\\u0000-\u001f\uD800-\uDFFF]/.test(text)) return '"' + text + '"';
  if (LONE.test(text)) throw new RenderError("E_INPUT", "lone surrogate in model text");
  return JSON.stringify(text);
}

/** Write wire values after type conversion. JCS orders keys by UTF-16 code units. */
export function writeModelJson(value: unknown, pretty = false): string {
  const out: string[] = [];
  streamModelJson(value, chunk => out.push(chunk), pretty);
  return out.join("");
}

/** Emit canonical text one token at a time, with an optional digest projection. */
export function streamModelJson(value: unknown, emit: (chunk: string) => void, pretty = false,
  project?: (value: object) => unknown): void {
  const stack: Frame[] = [];
  const active = new Set<object>();
  for (;;) {
    if (project && value && typeof value === "object") value = project(value);
    if (value === null || typeof value === "boolean") emit(String(value));
    else if (typeof value === "string") emit(quote(value));
    else if (typeof value === "number" && Number.isFinite(value) && !Object.is(value, -0)) emit(String(value));
    else if (value && typeof value === "object" && !active.has(value)) {
      active.add(value);
      const keys = Array.isArray(value) ? null : Object.keys(value).sort();
      const length = keys ? keys.length : (value as unknown[]).length;
      stack.push({ value, keys, length, next: 0 });
      emit(keys ? "{" : "[");
    } else throw new RenderError("E_INPUT", "invalid model wire value");

    while (stack.length) {
      const frame = stack[stack.length - 1];
      if (frame.next < frame.length) {
        if (frame.next > 0) emit(pretty ? ", " : ",");
        if (frame.keys) {
          const key = frame.keys[frame.next++];
          emit(quote(key) + (pretty ? ": " : ":"));
          value = (frame.value as Record<string, unknown>)[key];
        } else {
          value = (frame.value as unknown[])[frame.next++];
          if (pretty && typeof value === "object") emit("\n");
        }
        break;
      }
      emit(frame.keys ? "}" : "]");
      active.delete(frame.value);
      stack.pop();
    }
    if (!stack.length) return;
  }
}
