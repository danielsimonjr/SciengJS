import { inputError, limitError } from "../errors.ts";
import { LIMITS } from "../limits.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { YamlLine } from "./scalar.ts";

type Mapping = { [key: string]: YamlValue };

/** A YAML 1.2 data value with string keys and no tags or references. */
export type YamlValue = null | boolean | string | number | YamlValue[] | Mapping;

/** Characters forbidden in YAML 1.2 documents (control chars, C1 controls, lone surrogates, BOM non-chars). */
const BAD_YAML_CHAR = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x84\x86-\x9f\ud800-\udfff\ufffe\uffff]/u;

/** Read one bounded data document. A collection uses a level, and each value, including null, uses one node. */
export function parseYaml(source: string): YamlValue {
  if (Buffer.byteLength(source) > LIMITS.maxSourceBytes.default) throw limitError("maxSourceBytes", "YAML source too large");
  const text = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  const maxLines = LIMITS.maxYamlLines.default;
  const lines = text.indexOf("\r") === -1 ? text.split("\n", maxLines + 2) : text.split(/\r\n?|\n/, maxLines + 2);
  const lastCode = text.length > 0 ? text.charCodeAt(text.length - 1) : -1;
  const finalBreak = lastCode === 10 || lastCode === 13;
  if (finalBreak) lines.pop();
  if (lines.length > maxLines) throw limitError("maxYamlLines", "too many YAML lines", { line: maxLines + 1, column: 1 });
  if (BAD_YAML_CHAR.test(text)) {
    for (let i = 0; i < lines.length; i++) {
      const bad = lines[i]!.search(BAD_YAML_CHAR);
      if (bad >= 0) throw inputError(i + 1, "invalid YAML character", bad + 1);
    }
  }

  let nodes = 0;
  function count(line: YamlLine, depth?: number): void {
    if (depth !== undefined && depth >= MAX_NESTING) throw nestingError("YAML document", line.line, line.at + 1);
    if (++nodes > LIMITS.maxYamlNodes.default) throw limitError("maxYamlNodes", "too many YAML values", { line: line.line, column: line.at + 1 });
  }

  // Flow collections occupy one line. Plain values stop at the punctuation of the current collection.
  function inline(line: YamlLine, depth: number, flow = false): YamlValue {
    const ch0 = line.at < line.text.length ? line.text.charCodeAt(line.at) : -1;
    if (ch0 !== 91 && ch0 !== 123) {
      count(line);
      return line.scalar(flow);
    }
    count(line, depth);
    const list = ch0 === 91;
    const endCode = list ? 93 : 125;
    const items: YamlValue[] = [];
    const map: Mapping = {};
    line.at++;
    line.skip();
    while (line.at < line.text.length ? line.text.charCodeAt(line.at) !== endCode : true) {
      if (list) {
        items.push(inline(line, depth + 1, true));
      } else {
        const at = line.at;
        const token = line.scalar(true);
        line.skip();
        const key = line.key(map, token, at);
        if (line.text.charCodeAt(line.at++) !== 58) throw line.bad("expected a colon after the key", line.at - 1);
        line.skip();
        const c = line.at < line.text.length ? line.text.charCodeAt(line.at) : -1;
        if (c === 44 || c === endCode) {
          count(line);
          map[key] = null;
        } else {
          map[key] = inline(line, depth + 1, true);
        }
      }
      line.skip();
      const sep = line.at < line.text.length ? line.text.charCodeAt(line.at) : -1;
      if (sep === endCode) break;
      if (sep !== 44) throw line.bad("expected a comma or " + (list ? "]" : "}"));
      line.at++;
      line.skip();
    }
    line.at++;
    return list ? items : map;
  }

  let next = 0;
  let pending: YamlLine | undefined;
  // Leave the first content line in place. A block scalar instead reads raw lines, including comments.
  function peek(): YamlLine | undefined {
    if (pending?.line === next + 1) return pending;
    while (next < lines.length) {
      pending = new YamlLine(lines[next], next + 1);
      if (!pending.end()) return pending;
      next++;
    }
    return undefined;
  }

  function finish(line: YamlLine): void {
    if (!line.end()) throw line.bad("unexpected text after the YAML value");
  }

  function multiline(line: YamlLine, parent: number): string {
    count(line);
    const folded = line.text[line.at++] === ">";
    const chomp = line.ch;
    if (chomp === "+" || chomp === "-") line.at++;
    if (/[1-9]/.test(line.ch)) throw line.unsupported("explicit block scalar indentation is not supported");
    finish(line);
    let width: number | undefined;
    let leading = 0;
    let extra = false;
    let value = "";
    let breaks = 0;
    while (next < lines.length) {
      const raw = lines[next];
      let spaces = 0;
      while (raw[spaces] === " ") spaces++;
      if (spaces !== raw.length) {
        if (spaces <= parent) break;
        if (width === undefined) width = spaces;
        // A less indented comment starts the trailing comments (§8.1.1.2).
        if (spaces < width && raw[spaces] === "#") break;
        if (spaces < width || leading > width) throw inputError(next + 1, "invalid block scalar indentation", spaces + 1);
      } else if (width === undefined) {
        leading = Math.max(leading, spaces);
      }
      const part = raw.slice(width ?? raw.length);
      if (part !== "") {
        const indented = part[0] === " " || part[0] === "\t";
        if (folded && value !== "" && !extra && !indented) {
          value += breaks === 1 ? " " : "\n".repeat(breaks - 1);
        } else {
          value += "\n".repeat(breaks);
        }
        value += part;
        extra = indented;
        breaks = 0;
      }
      next++;
      if (next < lines.length || finalBreak) breaks++;
    }
    if (chomp === "+") return value + "\n".repeat(breaks);
    return chomp === "-" || value === "" || !breaks ? value : value + "\n";
  }

  function value(line: YamlLine, depth: number, parent: number): YamlValue {
    const c = line.at < line.text.length ? line.text.charCodeAt(line.at) : -1;
    if (c === 124 || c === 62) return multiline(line, parent);
    const result = inline(line, depth);
    finish(line);
    return result;
  }

  function child(line: YamlLine, indent: number, depth: number, item: boolean): YamlValue {
    if (!line.end()) {
      // A dash can be followed directly by another sequence or a compact mapping.
      return item ? block(line, depth, indent) : value(line, depth, indent);
    }
    const below = peek();
    if (below && (below.at > indent || (!item && below.at === indent && below.separated("-")))) {
      next++;
      return block(below, depth, indent);
    }
    count(line);
    return null;
  }

  function block(first: YamlLine, depth: number, parent: number): YamlValue {
    const indent = first.at;
    if (first.separated("-")) {
      count(first, depth);
      const list: YamlValue[] = [];
      let item = first;
      for (;;) {
        item.at++;
        list.push(child(item, indent, depth + 1, true));
        const following = peek();
        if (!following || following.at !== indent || !following.separated("-")) return list;
        next++;
        item = following;
      }
    }
    const c0 = first.at < first.text.length ? first.text.charCodeAt(first.at) : -1;
    if (c0 === 91 || c0 === 123 || c0 === 124 || c0 === 62) return value(first, depth, parent);
    const map: Mapping = {};
    let entry = first;
    for (;;) {
      const token = entry.scalar(false);
      entry.skip();
      if (!entry.separated(":")) {
        if (entry !== first) throw entry.bad("expected a mapping key and colon");
        count(first);
        finish(entry);
        return token;
      }
      if (entry === first) count(first, depth);
      const key = entry.key(map, token, indent);
      entry.at++;
      map[key] = child(entry, indent, depth + 1, false);
      const following = peek();
      if (!following || following.at !== indent || (indent === 0 && (following.separated("...") || following.separated("---")))) return map;
      next++;
      entry = following;
    }
  }

  function document(): YamlValue {
    let start = peek();
    if (!start) throw inputError(1, "expected one YAML document", 1);
    if (start.at === 0 && start.separated("...")) throw start.bad("missing YAML document");
    if (start.at === 0 && start.separated("---")) {
      start.at += 3;
      next++;
      if (!start.end()) return value(start, 0, 0);
      start = peek();
      if (!start || (start.at === 0 && start.separated("..."))) return null;
      if (start.at === 0 && start.separated("---")) throw start.unsupported("only one YAML document is supported");
    }
    next++;
    return block(start, 0, 0);
  }
  const result = document();
  let rest = peek();
  if (rest?.at === 0 && rest.separated("...")) {
    rest.at += 3;
    finish(rest);
    next++;
    rest = peek();
  }
  if (rest?.at === 0 && rest.separated("---")) throw rest.unsupported("only one YAML document is supported");
  if (rest) throw rest.bad("unexpected YAML content or indentation");
  return result;
}
