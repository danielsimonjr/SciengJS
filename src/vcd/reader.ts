/**
 * The reader of the four-state value change dump of the design section "VCD". The reader makes one forward scan of the
 * source. It reads the header, selects the signals, and keeps only the changes of those signals inside the window.
 */
import { WarningKinds } from "../diagnostics.ts";
import { inputError, RenderError, stageError } from "../errors.ts";
import { DEFAULT_VCD_CELLS, DEFAULT_VCD_SIGNALS, MAX_VCD_SIGNALS } from "../option-limits.ts";
import { countRead } from "../scan-work.ts";

export { DEFAULT_VCD_CELLS, DEFAULT_VCD_SIGNALS, MAX_VCD_SIGNALS, MAX_VCD_SIGNALS_CHARS } from "../option-limits.ts";

/** The deepest nesting of the scopes, in levels. */
export const MAX_VCD_SCOPE_DEPTH = 32;
/** The most scopes and variables of one header, together. */
export const MAX_VCD_DECLARATIONS = 65536;
/** The most characters of one word of a scope or of a variable (a kind, a type, a size, a name or a code), and of a range. */
export const MAX_VCD_WORD_CHARS = 256;
/** The most bits of a signal that the diagram shows. */
export const MAX_VCD_VECTOR_BITS = 1024;
/** The most cells of one row. */
export const MAX_VCD_CELLS = 512;
/** The most changes that the reader keeps for the window. */
export const MAX_VCD_CHANGES = 65536;

/** The largest time, and the largest end of a window. */
const MAX_TIME = Number.MAX_SAFE_INTEGER;
/** The types of a variable that the diagram cannot show. */
const VALUE_TYPES: readonly string[] = ["real", "realtime", "string"];
const TIMESCALE_WORD = /^(1|10|100)(s|ms|us|ns|ps|fs)$/;
const WHOLE_NUMBER = /^[0-9]+$/;

/** The options of the window: the names of the signals, and the times of the start, the end and one cell. */
export interface VcdOptions {
  signals?: string;
  from?: number;
  to?: number;
  step?: number;
}

/** The time unit of a dump. */
export interface VcdTimescale {
  value: number;
  unit: string;
}

/** One scope of the header. `parent` is the position of the scope around it in the scope list. */
export interface VcdScope {
  name: string;
  kind: string;
  parent?: number;
  line: number;
}

/** One variable of the header. `scope` is the position of its scope in the scope list. */
export interface VcdVariable {
  name: string;
  type: string;
  /** The number of the bits. */
  size: number;
  /** The identifier code. Two variables can share one code. */
  code: string;
  /** The bit select or the part select, for example `[7:0]`. */
  range?: string;
  scope?: number;
  /** The names of the scopes and the name, with a `.` between them. */
  path: string;
  line: number;
}

/** One selected signal with its kept changes. Two signals that share one code share the two lists. */
export interface VcdSignal {
  variable: VcdVariable;
  /** The name of the row. */
  name: string;
  /** The value before the window: `size` characters of `0`, `1`, `x` and `z`. A signal with no such value has none. */
  initial?: string;
  /** The times of the kept changes, in sequence. No two are equal. */
  times: number[];
  /** The value of each kept change: `size` characters of `0`, `1`, `x` and `z`. */
  values: string[];
}

/** The window of a diagram: the times from `from` up to, but not including, `to`, with one cell for each `step`. */
export interface VcdWindow {
  from: number;
  to: number;
  step: number;
}

/** One dump, as the sampling and the structure output read it. */
export interface VcdDump {
  timescale?: VcdTimescale;
  scopes: VcdScope[];
  variables: VcdVariable[];
  /** The first time mark of the dump, or 0. */
  start: number;
  /** The last time mark of the dump, or 0. */
  end: number;
  window: VcdWindow;
  signals: VcdSignal[];
  warnings: string[];
}

/** One word of the source with its position. */
interface Word {
  text: string;
  line: number;
  column: number;
}

/** The forward reader of the words of a source. */
interface Words {
  source: string;
  index: number;
  line: number;
  lineStart: number;
}

/** The state of one identifier code: its size, and the kept changes when a selected signal has the code. */
interface CodeState {
  size: number;
  selected: boolean;
  /** The value of the last change, also before or after the window. */
  last?: string;
  initial?: string;
  times: number[];
  values: string[];
}

/** The header of a dump. */
interface Header {
  timescale?: VcdTimescale;
  scopes: VcdScope[];
  variables: VcdVariable[];
  codes: Map<string, CodeState>;
  warnings: string[];
}

const plainError = (message: string): RenderError => new RenderError("E_INPUT", message);
const plainLimit = (message: string): RenderError => new RenderError("E_LIMIT", message, { limit: "unregistered" });
const faultAt = (word: Word, message: string): RenderError => inputError(word.line, message, word.column);
const limitAt = (word: Word, message: string): RenderError => new RenderError("E_LIMIT", `line ${word.line}: ${message}`, { limit: "unregistered", line: word.line, column: word.column });

/** Whether the character code is a blank between two words: a space, a tab, a line feed or a carriage return. */
function isBlank(code: number): boolean {
  return code <= 32 && (code === 32 || code === 10 || code === 13 || code === 9);
}

/** Reads the next word, or undefined at the end of the source. The reader counts each character that it passes. */
function nextWord(words: Words): Word | undefined {
  const { source } = words;
  const len = source.length;
  const first = words.index;
  let index = first;
  while (index < len) {
    const code = source.charCodeAt(index);
    if (!isBlank(code)) break;
    index += 1;
    if (code === 10) {
      words.line += 1;
      words.lineStart = index;
    }
  }
  const start = index;
  while (index < len && !isBlank(source.charCodeAt(index))) index += 1;
  words.index = index;
  countRead(first, index);
  if (index === start) return undefined;
  return { text: source.slice(start, index), line: words.line, column: start - words.lineStart + 1 };
}

const noEnd = (keyword: Word): RenderError => faultAt(keyword, `the section ${keyword.text} has no $end`);

/** Reads and drops the words of a section up to its `$end`. */
function skipSection(words: Words, keyword: Word): void {
  for (;;) {
    const word = nextWord(words);
    if (word === undefined) throw noEnd(keyword);
    if (word.text === "$end") return;
  }
}

/** Reads the `$end` of a section that holds no word. */
function expectEnd(words: Words, keyword: Word): void {
  const word = nextWord(words);
  if (word === undefined) throw noEnd(keyword);
  if (word.text !== "$end") throw faultAt(word, `the word ${JSON.stringify(word.text)} must be $end`);
}

/** Reads the words of a section up to its `$end`. */
function sectionWords(words: Words, keyword: Word): Word[] {
  const found: Word[] = [];
  for (;;) {
    const word = nextWord(words);
    if (word === undefined) throw noEnd(keyword);
    if (word.text === "$end") return found;
    found.push(word);
  }
}

/** Rejects a word of a scope or of a variable that is longer than the limit. */
function checkLength(word: Word): void {
  if (word.text.length > MAX_VCD_WORD_CHARS) throw limitAt(word, `a word of the header has more than ${MAX_VCD_WORD_CHARS} characters`);
}

/** Reads the words of a `$timescale` section: the number and the unit, as one word or as two words. */
function readTimescale(words: Words, keyword: Word): VcdTimescale {
  const parts = sectionWords(words, keyword).map((word) => word.text);
  const match = parts.length === 1 || parts.length === 2 ? TIMESCALE_WORD.exec(parts.join("")) : null;
  if (match === null || (parts.length === 2 && parts[0] !== match[1])) {
    throw faultAt(keyword, `the $timescale must be 1, 10 or 100 and one of the units s, ms, us, ns, ps and fs; this one is ${JSON.stringify(parts.join(" "))}`);
  }
  return { value: Number(match[1]), unit: match[2]! };
}

/** Reads the words of a `$var` section into a variable of the scope `scope`, whose path is `prefix`. */
function readVariable(words: Words, keyword: Word, scope: number | undefined, prefix: string, codes: Map<string, CodeState>): VcdVariable {
  const parts = sectionWords(words, keyword);
  if (parts.length < 4) throw faultAt(keyword, "a $var needs a type, a size, a code and a name");
  const [type, sizeWord, code, nameWord] = parts as [Word, Word, Word, Word];
  checkLength(type);
  checkLength(sizeWord);
  if (!WHOLE_NUMBER.test(sizeWord.text)) throw faultAt(sizeWord, `the size ${JSON.stringify(sizeWord.text)} of a $var must be a whole number`);
  checkLength(code);
  checkLength(nameWord);
  let name = nameWord.text;
  let range = "";
  const bracket = name.indexOf("[");
  if (bracket > 0 && name.endsWith("]")) {
    range = name.slice(bracket);
    name = name.slice(0, bracket);
  }
  for (const word of parts.slice(4)) {
    checkLength(word);
    if (!word.text.startsWith("[") || !word.text.endsWith("]")) {
      throw faultAt(word, `the word ${JSON.stringify(word.text)} after the name of a $var must be a range in square brackets`);
    }
    range += word.text;
    if (range.length > MAX_VCD_WORD_CHARS) throw limitAt(word, `the range of a $var has more than ${MAX_VCD_WORD_CHARS} characters`);
  }
  const size = Number(sizeWord.text);
  const known = codes.get(code.text);
  if (known === undefined) codes.set(code.text, { size, selected: false, times: [], values: [] });
  else if (known.size !== size) throw faultAt(code, `the code ${JSON.stringify(code.text)} has a variable of ${known.size} bits already; this variable has ${size}`);
  return {
    name,
    type: type.text,
    size,
    code: code.text,
    ...(range === "" ? {} : { range }),
    ...(scope === undefined ? {} : { scope }),
    path: prefix + name,
    line: keyword.line,
  };
}

/** Reads the header: each section up to `$enddefinitions $end`. */
function readHeader(words: Words): Header {
  const header: Header = { scopes: [], variables: [], codes: new Map(), warnings: [] };
  /** The open scopes, the outer scope first: the position of each in the scope list, and the path of its variables. */
  const open: { scope: number; prefix: string }[] = [];
  const unknown = new WarningKinds();
  for (;;) {
    const keyword = nextWord(words);
    if (keyword === undefined) throw plainError("the header has no $enddefinitions section");
    const top = open[open.length - 1];
    switch (keyword.text) {
      case "$enddefinitions":
        expectEnd(words, keyword);
        for (const name of unknown.kept.keys()) header.warnings.push(`the header keyword ${name} is not in the subset; the reader skips its section`);
        const summary = unknown.summary();
        if (summary !== undefined) header.warnings.push(summary);
        return header;
      case "$comment":
      case "$date":
      case "$version":
        skipSection(words, keyword);
        break;
      case "$timescale":
        header.timescale = readTimescale(words, keyword);
        break;
      case "$scope": {
        const parts = sectionWords(words, keyword);
        if (parts.length !== 2) throw faultAt(keyword, "a $scope needs a kind and a name");
        const [kind, name] = parts as [Word, Word];
        checkLength(kind);
        checkLength(name);
        if (open.length + 1 > MAX_VCD_SCOPE_DEPTH) throw limitAt(keyword, `the scopes nest deeper than ${MAX_VCD_SCOPE_DEPTH} levels`);
        if (header.scopes.length + header.variables.length + 1 > MAX_VCD_DECLARATIONS) throw limitAt(keyword, `the header has more than ${MAX_VCD_DECLARATIONS} scopes and variables`);
        open.push({ scope: header.scopes.length, prefix: `${top === undefined ? "" : top.prefix}${name.text}.` });
        header.scopes.push({ name: name.text, kind: kind.text, ...(top === undefined ? {} : { parent: top.scope }), line: keyword.line });
        break;
      }
      case "$upscope":
        expectEnd(words, keyword);
        if (top === undefined) throw faultAt(keyword, "this $upscope closes no scope");
        open.pop();
        break;
      case "$var": {
        const variable = readVariable(words, keyword, top?.scope, top === undefined ? "" : top.prefix, header.codes);
        if (header.scopes.length + header.variables.length + 1 > MAX_VCD_DECLARATIONS) throw limitAt(keyword, `the header has more than ${MAX_VCD_DECLARATIONS} scopes and variables`);
        header.variables.push(variable);
        break;
      }
      default:
        if (!keyword.text.startsWith("$") || keyword.text === "$end") throw faultAt(keyword, `the word ${JSON.stringify(keyword.text)} is not a keyword of the header`);
        skipSection(words, keyword);
        unknown.add(keyword.text, true);
    }
  }
}

/** The name of a variable with its range. */
function withRange(variable: VcdVariable, base: string): string {
  return variable.range === undefined ? base : base + variable.range;
}

/** Whether the diagram can show the variable: a type with bit values, and a size inside the limit. */
function canShow(variable: VcdVariable): boolean {
  return !VALUE_TYPES.includes(variable.type) && variable.size >= 1 && variable.size <= MAX_VCD_VECTOR_BITS;
}

/** Rejects a variable of the option `signals` that the diagram cannot show. The error has the line of the variable. */
function checkShown(variable: VcdVariable): void {
  if (VALUE_TYPES.includes(variable.type)) {
    throw inputError(variable.line, `the diagram cannot show the variable ${variable.path} of the type ${variable.type}`);
  }
  if (variable.size < 1 || variable.size > MAX_VCD_VECTOR_BITS) {
    const message = `line ${variable.line}: the variable ${variable.path} has ${variable.size} bits; the diagram shows a variable of 1 to ${MAX_VCD_VECTOR_BITS} bits`;
    throw stageError(variable.size < 1 ? "E_INPUT" : "unregistered", message, { line: variable.line });
  }
}

/** Adds a variable to the list of a key. */
function addTo(index: Map<string, VcdVariable[]>, key: string, variable: VcdVariable): void {
  const list = index.get(key);
  if (list === undefined) index.set(key, [variable]);
  else if (!list.includes(variable)) list.push(variable);
}

/** The variables of the option `signals`, in the order of the option. A path wins over a name. */
function selectNamed(option: string, variables: readonly VcdVariable[]): VcdVariable[] {
  const items = option.split(",").map((item) => item.trim());
  if (items.includes("")) throw plainError("option signals has an empty item");
  if (items.length > MAX_VCD_SIGNALS) throw plainLimit(`option signals names ${items.length} signals; the limit is ${MAX_VCD_SIGNALS}`);
  const paths = new Map<string, VcdVariable[]>();
  const names = new Map<string, VcdVariable[]>();
  for (const variable of variables) {
    addTo(paths, variable.path, variable);
    addTo(paths, withRange(variable, variable.path), variable);
    addTo(names, variable.name, variable);
    addTo(names, withRange(variable, variable.name), variable);
  }
  return items.map((item) => {
    const found = paths.get(item) ?? names.get(item);
    if (found === undefined) throw plainError(`option signals: no variable has the path or the name ${JSON.stringify(item)}`);
    if (found.length > 1) {
      throw plainError(`option signals: the item ${JSON.stringify(item)} fits ${found.length} variables, for example ${found[0]!.path} and ${found[1]!.path}; give the path`);
    }
    checkShown(found[0]!);
    return found[0]!;
  });
}

/** Selects the variables of the diagram and gives each row its name. Two rows with one name show their paths. */
function selectSignals(option: string | undefined, header: Header): VcdSignal[] {
  let chosen: VcdVariable[];
  if (option === undefined) {
    const shown = header.variables.filter(canShow);
    if (shown.length === 0) throw plainError("the dump declares no variable that the diagram can show");
    chosen = shown.slice(0, DEFAULT_VCD_SIGNALS);
    if (shown.length > DEFAULT_VCD_SIGNALS) {
      header.warnings.push(`the diagram shows the first ${DEFAULT_VCD_SIGNALS} of ${shown.length} signals; the option signals selects other signals`);
    }
  } else {
    chosen = selectNamed(option, header.variables);
  }
  const uses = new Map<string, number>();
  for (const variable of chosen) {
    const label = withRange(variable, variable.name);
    uses.set(label, (uses.get(label) ?? 0) + 1);
  }
  return chosen.map((variable) => {
    const state = header.codes.get(variable.code)!;
    state.selected = true;
    const label = withRange(variable, variable.name);
    return { variable, name: uses.get(label) === 1 ? label : withRange(variable, variable.path), times: state.times, values: state.values };
  });
}

const PAD_ZERO = ["", "0", "00", "000", "0000", "00000", "000000", "0000000", "00000000"];

/** Extends a value to `size` bits on the left: with `x` or `z` when that is its first bit, and with `0` in each other case. */
function extend(bits: string, size: number): string {
  const diff = size - bits.length;
  if (diff === 0) return bits;
  const c0 = bits.charCodeAt(0);
  if (c0 !== 120 && c0 !== 122) {
    return (diff <= 8 ? PAD_ZERO[diff]! : "0".repeat(diff)) + bits;
  }
  return (c0 === 120 ? "x" : "z").repeat(diff) + bits;
}

/** The smallest gap between two times of a list that rises, or undefined for a list with fewer than two times. */
function smallestGap(times: readonly number[]): number | undefined {
  let gap: number | undefined;
  for (let index = 1; index < times.length; index += 1) {
    const here = times[index]! - times[index - 1]!;
    if (gap === undefined || here < gap) gap = here;
  }
  return gap;
}

/** The state of the scan of the body. */
interface Body {
  time: number;
  /** True after the first time mark. */
  marked: boolean;
  start: number;
  end: number;
  /** The start of the window, when the scan knows it. */
  from: number | undefined;
  /** The time at which the reader stops to keep changes. */
  until: number;
  /** The times at which a selected signal changed its value inside the window, in sequence. */
  changeTimes: number[];
  /** The most times of `changeTimes`. A change at a later time is not kept. */
  maxTimes: number;
  kept: number;
  valueWarning: boolean;
}

/** Records one value change of a selected code at the time of the body. */
function recordChangeAt(body: Body, state: CodeState, value: string, line: number, column: number): void {
  if (value === state.last) return;
  state.last = value;
  if (body.from === undefined || body.time < body.from) {
    state.initial = value;
    return;
  }
  if (body.time >= body.until) return;
  const times = body.changeTimes;
  if (times[times.length - 1] !== body.time) {
    if (times.length >= body.maxTimes) return;
    times.push(body.time);
  }
  const count = state.times.length;
  if (count > 0 && state.times[count - 1] === body.time) {
    // A second change at one time replaces the first one. A change back to the value before that time is no change.
    state.times.pop();
    state.values.pop();
    body.kept -= 1;
    if (value === (count > 1 ? state.values[count - 2] : state.initial)) return;
  }
  body.kept += 1;
  if (body.kept > MAX_VCD_CHANGES) {
    throw new RenderError(
      "E_LIMIT",
      `line ${line}: the window holds more than ${MAX_VCD_CHANGES} changes of the selected signals; give a smaller window`,
      { limit: "unregistered", line, column },
    );
  }
  state.times.push(body.time);
  state.values.push(value);
}

/** Reads the body: the time marks and the value changes up to the end of the source. */
function readBody(words: Words, header: Header, options: VcdOptions): Body {
  const body: Body = {
    time: 0,
    marked: false,
    start: 0,
    end: 0,
    from: options.from,
    until: Number.POSITIVE_INFINITY,
    changeTimes: [],
    maxTimes: Number.POSITIVE_INFINITY,
    kept: 0,
    valueWarning: false,
  };
  if (options.to !== undefined) body.until = options.to;
  else if (options.step === undefined) body.maxTimes = DEFAULT_VCD_CELLS + 1;
  else if (options.from !== undefined) body.until = options.from + DEFAULT_VCD_CELLS * options.step;

  const { source } = words;
  const len = source.length;
  const codes = header.codes;
  // Direct lookup table for 1-character ASCII identifier codes (the common case in VCD dumps).
  const codeByAscii: (CodeState | undefined)[] = new Array<CodeState | undefined>(128);
  for (const [k, v] of codes) {
    if (k.length === 1) {
      const c = k.charCodeAt(0);
      if (c < 128) codeByAscii[c] = v;
    }
  }

  let index = words.index;
  let line = words.line;
  let lineStart = words.lineStart;
  let counted = index;
  let pastWindow = false;

  const wordObj = (start: number, end: number, wLine: number, wLineStart: number): Word => ({
    text: source.slice(start, end),
    line: wLine,
    column: start - wLineStart + 1,
  });

  for (;;) {
    while (index < len) {
      const c = source.charCodeAt(index);
      if (c > 32 || (c !== 32 && c !== 10 && c !== 13 && c !== 9)) break;
      index += 1;
      if (c === 10) {
        line += 1;
        lineStart = index;
      }
    }
    const start = index;
    while (index < len) {
      const c = source.charCodeAt(index);
      if (c <= 32 && (c === 32 || c === 10 || c === 13 || c === 9)) break;
      index += 1;
    }
    if (index === start) {
      countRead(counted, index);
      words.index = index;
      words.line = line;
      words.lineStart = lineStart;
      return body;
    }
    const wordEnd = index;
    const wLine = line;
    const wLineStart = lineStart;
    const c0 = source.charCodeAt(start);

    if (c0 === 35) {
      // Time mark `#<digits>`.
      countRead(counted, wordEnd);
      counted = wordEnd;
      if (wordEnd === start + 1) {
        const w = wordObj(start, wordEnd, wLine, wLineStart);
        throw faultAt(w, `the time ${JSON.stringify(w.text)} must be # and a whole number`);
      }
      let time = 0;
      for (let k = start + 1; k < wordEnd; k++) {
        const d = source.charCodeAt(k) - 48;
        if (d < 0 || d > 9) {
          const w = wordObj(start, wordEnd, wLine, wLineStart);
          throw faultAt(w, `the time ${JSON.stringify(w.text)} must be # and a whole number`);
        }
        time = time * 10 + d;
      }
      if (time > MAX_TIME) {
        const w = wordObj(start, wordEnd, wLine, wLineStart);
        throw limitAt(w, `the time ${JSON.stringify(w.text)} is more than ${MAX_TIME}`);
      }
      if (time < body.time) {
        throw faultAt(wordObj(start, wordEnd, wLine, wLineStart), `the time ${time} is less than the time ${body.time} before it`);
      }
      body.time = time;
      body.end = time;
      if (!body.marked) {
        body.marked = true;
        body.start = time;
        if (body.from === undefined) {
          body.from = time;
          if (options.to === undefined && options.step !== undefined) body.until = time + DEFAULT_VCD_CELLS * options.step;
        }
      }
      if (
        !pastWindow &&
        body.from !== undefined &&
        time >= body.from &&
        (time >= body.until || (body.changeTimes.length >= body.maxTimes && body.changeTimes[body.changeTimes.length - 1] !== time))
      ) {
        pastWindow = true;
      }
      continue;
    }

    if (c0 === 48 || c0 === 49 || c0 === 120 || c0 === 88 || c0 === 122 || c0 === 90) {
      // Scalar value change `<bit><code>`.
      if (wordEnd === start + 1) {
        const w = wordObj(start, wordEnd, wLine, wLineStart);
        throw faultAt(w, `the value change ${JSON.stringify(w.text)} has no identifier code`);
      }
      let state: CodeState | undefined;
      if (wordEnd === start + 2) {
        const cc = source.charCodeAt(start + 1);
        state = cc < 128 ? codeByAscii[cc] : codes.get(source.slice(start + 1, wordEnd));
      } else {
        state = codes.get(source.slice(start + 1, wordEnd));
      }
      if (state === undefined) {
        const codeText = source.slice(start + 1, wordEnd);
        throw faultAt(wordObj(start, wordEnd, wLine, wLineStart), `no variable has the identifier code ${JSON.stringify(codeText)}`);
      }
      if (1 > state.size) {
        const w = wordObj(start, wordEnd, wLine, wLineStart);
        throw faultAt(w, `the value ${JSON.stringify(w.text)} has 1 bits, but the variable has ${state.size}`);
      }
      if (state.selected && !pastWindow) {
        const bit = c0 === 48 ? "0" : c0 === 49 ? "1" : c0 === 120 || c0 === 88 ? "x" : "z";
        const val = state.size === 1 ? bit : extend(bit, state.size);
        recordChangeAt(body, state, val, wLine, start - wLineStart + 1);
      }
      continue;
    }

    if (c0 === 98 || c0 === 66) {
      // Vector value change `b<bits> <code>`.
      const bitLen = wordEnd - start - 1;
      if (bitLen === 0) {
        const w = wordObj(start, wordEnd, wLine, wLineStart);
        throw faultAt(w, `the value ${JSON.stringify(w.text)} holds no bit`);
      }
      let hasUpper = false;
      for (let k = start + 1; k < wordEnd; k++) {
        const c = source.charCodeAt(k);
        if (c === 48 || c === 49 || c === 120 || c === 122) continue;
        if (c === 88 || c === 90) {
          hasUpper = true;
          continue;
        }
        const w = wordObj(start, wordEnd, wLine, wLineStart);
        throw faultAt(w, `the value ${JSON.stringify(w.text)} holds the character ${JSON.stringify(source.charAt(k))}; a value holds 0, 1, x and z only`);
      }
      // Scan the identifier code word that follows.
      while (index < len) {
        const c = source.charCodeAt(index);
        if (c > 32 || (c !== 32 && c !== 10 && c !== 13 && c !== 9)) break;
        index += 1;
        if (c === 10) {
          line += 1;
          lineStart = index;
        }
      }
      const codeStart = index;
      const cLine = line;
      const cLineStart = lineStart;
      while (index < len) {
        const c = source.charCodeAt(index);
        if (c <= 32 && (c === 32 || c === 10 || c === 13 || c === 9)) break;
        index += 1;
      }
      const codeEnd = index;
      if (codeEnd === codeStart) {
        const w = wordObj(start, wordEnd, wLine, wLineStart);
        throw faultAt(w, `the value change ${JSON.stringify(w.text)} has no identifier code`);
      }
      let state: CodeState | undefined;
      if (codeEnd === codeStart + 1) {
        const cc = source.charCodeAt(codeStart);
        state = cc < 128 ? codeByAscii[cc] : codes.get(source.slice(codeStart, codeEnd));
      } else {
        state = codes.get(source.slice(codeStart, codeEnd));
      }
      if (state === undefined) {
        const codeText = source.slice(codeStart, codeEnd);
        throw faultAt(wordObj(codeStart, codeEnd, cLine, cLineStart), `no variable has the identifier code ${JSON.stringify(codeText)}`);
      }
      if (bitLen > state.size) {
        const w = wordObj(start, wordEnd, wLine, wLineStart);
        throw faultAt(w, `the value ${JSON.stringify(w.text)} has ${bitLen} bits, but the variable has ${state.size}`);
      }
      if (state.selected && !pastWindow) {
        const rawBits = source.slice(start + 1, wordEnd);
        const bits = hasUpper ? rawBits.toLowerCase() : rawBits;
        const val = bitLen === state.size ? bits : extend(bits, state.size);
        recordChangeAt(body, state, val, wLine, start - wLineStart + 1);
      }
      continue;
    }

    if (c0 === 114 || c0 === 82 || c0 === 115 || c0 === 83) {
      // Real or string value change `r<num> <code>` or `s<str> <code>`.
      while (index < len) {
        const c = source.charCodeAt(index);
        if (c > 32 || (c !== 32 && c !== 10 && c !== 13 && c !== 9)) break;
        index += 1;
        if (c === 10) {
          line += 1;
          lineStart = index;
        }
      }
      const codeStart = index;
      while (index < len) {
        const c = source.charCodeAt(index);
        if (c <= 32 && (c === 32 || c === 10 || c === 13 || c === 9)) break;
        index += 1;
      }
      if (index === codeStart) {
        const w = wordObj(start, wordEnd, wLine, wLineStart);
        throw faultAt(w, `the value change ${JSON.stringify(w.text)} has no identifier code`);
      }
      body.valueWarning = true;
      continue;
    }

    const text = source.slice(start, wordEnd);
    if (text === "$comment") {
      countRead(counted, wordEnd);
      words.index = wordEnd;
      words.line = line;
      words.lineStart = lineStart;
      skipSection(words, { text, line: wLine, column: start - wLineStart + 1 });
      index = words.index;
      line = words.line;
      lineStart = words.lineStart;
      counted = index;
    } else if (text !== "$end" && text !== "$dumpvars" && text !== "$dumpall" && text !== "$dumpon" && text !== "$dumpoff") {
      throw faultAt({ text, line: wLine, column: start - wLineStart + 1 }, `the word ${JSON.stringify(text)} is not a time, a value change or a dump command`);
    }
  }
}

/** The window of the diagram, from the options and from the times that the scan found. */
function resolveWindow(body: Body, options: VcdOptions, warnings: string[]): VcdWindow {
  const from = body.from ?? 0;
  if (options.to !== undefined && options.to <= from) throw plainError(`the end of the window, ${options.to}, must be after its start, ${from}`);
  if (from > body.end) throw plainError(`the start of the window, ${from}, is after the end of the dump, ${body.end}`);
  const gap = smallestGap(body.changeTimes);
  if (options.to === undefined) {
    const step = options.step ?? gap ?? 1;
    const to = Math.min(from + DEFAULT_VCD_CELLS * step, body.end + step);
    if (to > MAX_TIME) throw plainLimit(`the end of the window is more than ${MAX_TIME}`);
    return { from, to, step };
  }
  const span = options.to - from;
  if (options.step !== undefined) {
    const cells = Math.ceil(span / options.step);
    if (cells > MAX_VCD_CELLS) throw plainLimit(`the window has ${cells} cells; the limit is ${MAX_VCD_CELLS}; give a larger step or a smaller window`);
    return { from, to: options.to, step: options.step };
  }
  let step = gap ?? Math.ceil(span / DEFAULT_VCD_CELLS);
  if (Math.ceil(span / step) > MAX_VCD_CELLS) {
    const wide = Math.ceil(span / MAX_VCD_CELLS);
    warnings.push(`the default step of ${step} gives more than ${MAX_VCD_CELLS} cells; the step is ${wide}`);
    step = wide;
  }
  return { from, to: options.to, step };
}

/**
 * Reads a VCD source in one forward scan. The header gives the scopes and the variables. The option `signals` selects
 * the rows, and the default is the first variables that the diagram can show. The body gives the changes: the reader
 * keeps those of the selected signals inside the window, and the last value before the window. A fault of the source
 * rejects with E_INPUT and the position of its word. A source or a window over a limit rejects with E_LIMIT.
 */
export function readVcd(source: string, options: VcdOptions = {}): VcdDump {
  const words: Words = { source, index: 0, line: 1, lineStart: 0 };
  const header = readHeader(words);
  const signals = selectSignals(options.signals, header);
  const body = readBody(words, header, options);
  if (body.valueWarning) header.warnings.push("the dump holds real or string value changes; the diagram ignores them");
  const window = resolveWindow(body, options, header.warnings);
  for (const signal of signals) {
    const initial = header.codes.get(signal.variable.code)!.initial;
    if (initial !== undefined) signal.initial = initial;
  }
  return {
    ...(header.timescale === undefined ? {} : { timescale: header.timescale }),
    scopes: header.scopes,
    variables: header.variables,
    start: body.start,
    end: body.end,
    window,
    signals,
    warnings: header.warnings,
  };
}
