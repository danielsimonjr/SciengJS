import { isDeepStrictEqual } from "node:util";
import { inputError, isRenderError, limitError, RenderError } from "../errors.ts";
import { parseLean, type LeanOutline } from "../lean/index.ts";
import { LIMITS } from "../limits.ts";
import { parseYaml, type YamlValue } from "../yaml/index.ts";
import { fitsImplicitKey } from "../yaml/scalar.ts";

const HEADER = "-- SciengJS YAML data v1\nimport Lean.Data.Json\n\ndef sciengData : Except String Lean.Json :=\n  Lean.Json.parse ";

function checkSize(bytes: number): void {
  if (bytes > LIMITS.maxSourceBytes.default) throw limitError("maxSourceBytes", "translated source exceeds the byte limit");
}

// JSON quoting also works for YAML. Escape control and line separator characters that JSON can leave intact.
function quoted(text: string): string {
  if (/[\ud800-\udfff]/u.test(text)) throw inputError(1, "expected a Unicode string");
  const json = JSON.stringify(text);
  // Limit the temporary matches of replace even for a string made entirely of controls.
  let result = "";
  for (let i = 0; i < json.length; i += 16384) {
    result += json.slice(i, i + 16384).replace(/[\x7f-\x9f\u2028-\u202e\u2066-\u2069\ufffe\uffff]/g,
      c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
    checkSize(result.length);
  }
  return result;
}

function scalar(value: string | number | boolean | null): string {
  if (typeof value === "string") return quoted(value);
  if (typeof value !== "number") return String(value);
  if (!Number.isFinite(value)) throw inputError(1, "expected a finite number");
  if (Object.is(value, -0)) return "-0";
  // Keep a large float in exponent form. An unmarked unsafe integer is outside the reader's grammar.
  return Number.isInteger(value) && !Number.isSafeInteger(value) ? value.toExponential() : String(value);
}

function keyText(key: string, block: boolean): string {
  const plain = block && /^[a-zA-Z_][a-zA-Z0-9_.-]*$/.test(key) && !/^(?:null|true|false)$/i.test(key);
  const text = plain ? key : quoted(key);
  if (!fitsImplicitKey(text)) throw new RenderError("E_UNSUPPORTED", "output YAML key exceeds 1024 characters");
  return text;
}

// Emit the same scalars as block YAML for a document or compact JSON inside the Lean string.
function encode(value: YamlValue, block: boolean): string {
  let text = "";
  let bytes = 0;
  function put(part: string): void {
    bytes += Buffer.byteLength(part);
    checkSize(bytes);
    text += part;
  }
  function write(node: YamlValue, indent: string): void {
    if (node === null || typeof node !== "object") {
      put(scalar(node));
      return;
    }
    const list = Array.isArray(node);
    const entries = Object.entries(node);
    if (!block || !entries.length) put(list ? "[" : "{");
    for (const [index, [key, item]] of entries.entries()) {
      if (block) {
        if (index) put("\n");
        put(indent);
        put(list ? "-" : keyText(key, true) + ":");
        put(item && typeof item === "object" && Object.keys(item).length ? "\n" : " ");
      } else {
        if (index) put(",");
        if (!list) put(keyText(key, false) + ":");
      }
      write(item, block ? indent + "  " : "");
    }
    if (!block || !entries.length) put(list ? "]" : "}");
  }
  write(value, "");
  if (block) put("\n");
  return text;
}

/** Writes a normalized YAML document with one trailing line break. */
export function writeYaml(value: YamlValue): string {
  return encode(value, true);
}

/** A root sciengLean key reserves the document for a Lean source and its outline, including unknown versions. */
export function isLeanDocument(value: YamlValue): value is { [key: string]: YamlValue; sciengLean: YamlValue } {
  return value !== null && typeof value === "object" && !Array.isArray(value) && Object.hasOwn(value, "sciengLean");
}

/** Checks an embedded Lean source against its entire outline, or stores inert JSON data in one Lean string. */
export function yamlToLean(value: YamlValue): string {
  if (isLeanDocument(value)) {
    if (value.sciengLean !== 1 || typeof value.sourceText !== "string") throw inputError(1, "expected a version 1 Lean document with sourceText");
    const sourceText = value.sourceText;
    const outline = parseLean(sourceText);
    if (!isDeepStrictEqual(value, { sciengLean: 1, ...outline, sourceText })) {
      throw inputError(1, "Lean source and outline do not match");
    }
    return sourceText;
  }
  const module = HEADER + JSON.stringify(encode(value, false)) + "\n";
  checkSize(Buffer.byteLength(module));
  return module;
}

function generatedData(source: string): YamlValue | undefined {
  if (source.startsWith(HEADER + '"') && source.endsWith('"\n')) {
    try {
      const json = JSON.parse(source.slice(HEADER.length, -1)) as string;
      const value = parseYaml(json);
      if (!isLeanDocument(value) && yamlToLean(value) === source) return value;
    } catch (error) {
      if (!(error instanceof SyntaxError) && !isRenderError(error)) throw error;
    }
  }
  return undefined;
}

/** Returns the data of an exact generated module. Any edit makes the whole module part of the source document. */
export function leanToYaml(source: string, outline: LeanOutline): string {
  const data = generatedData(source);
  if (data !== undefined) return writeYaml(data);
  return writeYaml({
    sciengLean: 1,
    imports: outline.imports,
    declarations: outline.declarations.map(entry => ({ ...entry })),
    sourceText: source,
  });
}
