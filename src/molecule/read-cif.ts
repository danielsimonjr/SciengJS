/**
 * The reader of a CIF file, of the design section "CIF source": a tokenizer for a subset of the CIF 1.1 syntax, and the
 * cell and the atom sites of the core dictionary from the first data block.
 */
import { inputError, RenderError } from "../errors.ts";
import { cellVectors, fractionalToCartesian } from "./cell.ts";
import { isKnownElement, normalizeSymbol } from "./elements.ts";
import { cutText, lineReader, MAX_COORDINATE, unknownElementWarnings, type Molecule, type MoleculeAtom, type MoleculeCell } from "./model.ts";

/** The most rows of a loop. */
export const MAX_CIF_LOOP_ROWS = 100000;
/** The most columns of a loop. */
export const MAX_CIF_LOOP_COLUMNS = 64;
/** The most characters of a text field, in UTF-16 code units. */
export const MAX_CIF_TEXT_CHARS = 65536;

/** One token of a CIF source. A `value` is a bare word. A `string` is a text in quotes or a text field. */
export interface CifToken {
  kind: "data" | "loop" | "tag" | "value" | "string";
  /** The name of a block, the tag in lower case, or the text of a value. The word `loop_` has no text. */
  text: string;
  /** The one-based line of the start of the token. */
  line: number;
}

const isBlank = (char: string): boolean => char === " " || char === "\t";

/**
 * Gives the tokens of a CIF source. The tokenizer goes forward only. A string or a text field with no end rejects with
 * E_INPUT, a text field over the limit with E_LIMIT, and a save frame, `global_` and `stop_` with E_UNSUPPORTED.
 */
export function* cifTokens(source: string): Generator<CifToken> {
  const lines = lineReader(source);
  /** The lines of the open text field, or undefined outside a text field. */
  let field: string[] | undefined;
  let fieldLine = 0;
  let fieldChars = 0;
  for (let text = lines.next(); text !== undefined; text = lines.next()) {
    const line = lines.line;
    let at = 0;
    if (field !== undefined) {
      if (!text.startsWith(";")) {
        fieldChars += text.length + 1;
        if (fieldChars > MAX_CIF_TEXT_CHARS) {
          throw new RenderError("E_LIMIT", `line ${fieldLine}: a text field has more than ${MAX_CIF_TEXT_CHARS} characters`, { limit: "unregistered", line: fieldLine });
        }
        field.push(text);
        continue;
      }
      yield { kind: "string", text: field.join("\n"), line: fieldLine };
      field = undefined;
      at = 1;
    } else if (text.startsWith(";")) {
      fieldChars = text.length - 1;
      if (fieldChars > MAX_CIF_TEXT_CHARS) {
        throw new RenderError("E_LIMIT", `line ${line}: a text field has more than ${MAX_CIF_TEXT_CHARS} characters`, { limit: "unregistered", line });
      }
      field = [text.slice(1)];
      fieldLine = line;
      continue;
    }
    while (at < text.length) {
      const char = text.charAt(at);
      if (isBlank(char)) {
        at += 1;
        continue;
      }
      if (char === "#") break;
      if (char === "'" || char === '"') {
        // The closing quote is the first quote with whitespace or the end of the line after it.
        let close = text.indexOf(char, at + 1);
        while (close !== -1 && close + 1 < text.length && !isBlank(text.charAt(close + 1))) close = text.indexOf(char, close + 1);
        if (close === -1) throw inputError(line, "a string in quotes has no end on its line");
        yield { kind: "string", text: text.slice(at + 1, close), line };
        at = close + 1;
        continue;
      }
      let end = at + 1;
      while (end < text.length && !isBlank(text.charAt(end))) end += 1;
      const word = text.slice(at, end);
      const lower = word.toLowerCase();
      at = end;
      if (word.startsWith("_")) yield { kind: "tag", text: lower, line };
      else if (lower.startsWith("data_")) yield { kind: "data", text: word.slice(5), line };
      else if (lower === "loop_") yield { kind: "loop", text: "", line };
      else if (lower.startsWith("save_")) throw new RenderError("E_UNSUPPORTED", `line ${line}: a CIF save frame is not supported`, { line });
      else if (lower === "global_" || lower === "stop_") throw new RenderError("E_UNSUPPORTED", `line ${line}: the CIF word ${lower} is not supported`, { line });
      else yield { kind: "value", text: word, line };
    }
  }
  if (field !== undefined) throw inputError(fieldLine, "a text field has no end");
}

/** A decimal number with an optional standard uncertainty in parentheses. The first group is the number. */
const CIF_NUMBER = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)(?:\(\d+\))?$/;

/** The value of a CIF number with no uncertainty, or undefined when the text is not a number or its value is not finite. */
export function parseCifNumber(text: string): number | undefined {
  const match = CIF_NUMBER.exec(text);
  if (match === null) return undefined;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

const LENGTH_TAGS = ["_cell_length_a", "_cell_length_b", "_cell_length_c"] as const;
const ANGLE_TAGS = ["_cell_angle_alpha", "_cell_angle_beta", "_cell_angle_gamma"] as const;
const GROUP_NAME_TAGS = ["_symmetry_space_group_name_h-m", "_space_group_name_h-m_alt"] as const;
const GROUP_NUMBER_TAGS = ["_symmetry_int_tables_number", "_space_group_it_number"] as const;
const OPERATION_TAGS = ["_symmetry_equiv_pos_as_xyz", "_space_group_symop_operation_xyz"] as const;
const LABEL = "_atom_site_label";
const SYMBOL = "_atom_site_type_symbol";
const FRACT_TAGS = ["_atom_site_fract_x", "_atom_site_fract_y", "_atom_site_fract_z"] as const;
const CARTN_TAGS = ["_atom_site_cartn_x", "_atom_site_cartn_y", "_atom_site_cartn_z"] as const;
/** The tags of the atom sites. A loop with one of them is the loop of the atom sites. */
const SITE_TAGS: readonly string[] = [LABEL, SYMBOL, ...FRACT_TAGS, ...CARTN_TAGS];
/** The tags whose values the reader keeps. */
const KEPT_TAGS = new Set<string>([...LENGTH_TAGS, ...ANGLE_TAGS, ...GROUP_NAME_TAGS, ...GROUP_NUMBER_TAGS, ...OPERATION_TAGS, ...SITE_TAGS]);
/** The mark of mmCIF: a tag of the category `atom_site` with a dot. */
const MMCIF = "_atom_site.";

/** One value that the reader keeps: its text, its line, and whether the value is a bare word. */
interface Kept {
  text: string;
  line: number;
  bare: boolean;
}

/** Whether a kept value is absent: no value, or the placeholder `?` or `.` as a bare word. */
function isAbsent(value: Kept | undefined): value is undefined {
  return value === undefined || (value.bare && (value.text === "?" || value.text === "."));
}

/** The loop that the reader reads now. */
interface OpenLoop {
  tags: string[];
  /** The kept values of each kept column, or undefined for a column that the reader does not keep. */
  columns: (Kept[] | undefined)[];
  /** The line of the first value of each row, for a loop of atom sites. */
  rowLines: number[] | undefined;
  values: number;
  line: number;
  lastLine: number;
}

/** The letters at the start of a text: one or two letters, as the element that they name. */
function elementOfText(text: string): string | undefined {
  const match = /^[A-Za-z]{1,2}/.exec(text);
  if (match === null) return undefined;
  const two = normalizeSymbol(match[0]);
  const first = two.charAt(0);
  return isKnownElement(two) || !isKnownElement(first) ? two : first;
}

/** Reads a number of a kept value. A value that is not a number rejects with E_INPUT and the given line. */
function numberOf(value: Kept | undefined, tag: string, line: number): number {
  const number = isAbsent(value) ? undefined : parseCifNumber(value.text);
  if (number === undefined) throw inputError(line, `the value "${value?.text ?? ""}" of ${tag} is not a number`);
  return number;
}

/**
 * Reads the first data block of a CIF file: the cell and the atom sites. The reader applies no symmetry operation. A
 * fault of the source rejects with E_INPUT and its line, a limit with E_LIMIT, and mmCIF with E_UNSUPPORTED.
 */
export function readCif(source: string): Molecule {
  const warnings: string[] = [];
  const items = new Map<string, Kept>();
  const seen = new Set<string>();
  let name: string | undefined;
  let pending: { tag: string; line: number } | undefined;
  let loop: OpenLoop | undefined;
  let sites: OpenLoop | undefined;
  let otherOperation = false;
  let lastLine = 1;

  const addTag = (tag: string, line: number): void => {
    if (tag.startsWith(MMCIF)) throw new RenderError("E_UNSUPPORTED", `line ${line}: the tag ${tag} is mmCIF; the engine reads the core CIF dictionary only`, { line });
    if (seen.has(tag)) throw inputError(line, `the tag ${tag} is in the block two times`);
    seen.add(tag);
  };
  const noteOperation = (value: Kept): void => {
    if (value.text.replace(/\s+/g, "").toLowerCase() !== "x,y,z") otherOperation = true;
  };
  const closeLoop = (): void => {
    if (loop === undefined) return;
    if (loop.tags.length === 0) throw inputError(loop.line, "a loop has no tag");
    if (loop.values === 0) throw inputError(loop.line, "a loop has no value");
    if (loop.values % loop.tags.length !== 0) {
      throw inputError(loop.lastLine, `a loop with ${loop.tags.length} tags has ${loop.values} values; the count is not a multiple of the tags`);
    }
    if (loop.rowLines !== undefined) sites = loop;
    loop = undefined;
  };

  for (const token of cifTokens(source)) {
    lastLine = token.line;
    if (token.kind === "data") {
      if (name !== undefined) {
        warnings.push(`line ${token.line}: the file has a second data block; the engine reads the first block only`);
        break;
      }
      name = token.text;
      continue;
    }
    if (name === undefined) throw inputError(token.line, "a CIF file starts with a data_ block header");
    if (token.kind === "tag") {
      if (pending !== undefined) throw inputError(pending.line, `the tag ${pending.tag} has no value`);
      addTag(token.text, token.line);
      if (loop !== undefined && loop.values === 0) {
        if (loop.tags.length === MAX_CIF_LOOP_COLUMNS) {
          throw new RenderError("E_LIMIT", `line ${token.line}: a loop has more than ${MAX_CIF_LOOP_COLUMNS} columns`, { limit: "unregistered", line: token.line });
        }
        loop.tags.push(token.text);
        loop.columns.push(KEPT_TAGS.has(token.text) ? [] : undefined);
        if (SITE_TAGS.includes(token.text)) {
          if (sites !== undefined) throw inputError(token.line, "the block has two loops of atom sites");
          loop.rowLines ??= [];
        }
      } else {
        closeLoop();
        pending = { tag: token.text, line: token.line };
      }
    } else if (token.kind === "loop") {
      if (pending !== undefined) throw inputError(pending.line, `the tag ${pending.tag} has no value`);
      closeLoop();
      loop = { tags: [], columns: [], rowLines: undefined, values: 0, line: token.line, lastLine: token.line };
    } else {
      const kept: Kept = { text: token.text, line: token.line, bare: token.kind === "value" };
      if (pending !== undefined) {
        if (KEPT_TAGS.has(pending.tag)) items.set(pending.tag, kept);
        if ((OPERATION_TAGS as readonly string[]).includes(pending.tag)) noteOperation(kept);
        pending = undefined;
      } else if (loop !== undefined) {
        // A loop with no tag keeps no value, and the end of the loop rejects it.
        const column = loop.values % loop.tags.length;
        if (column === 0) {
          if (loop.values / loop.tags.length === MAX_CIF_LOOP_ROWS) {
            throw new RenderError("E_LIMIT", `line ${token.line}: a loop has more than ${MAX_CIF_LOOP_ROWS} rows`, { limit: "unregistered", line: token.line });
          }
          loop.rowLines?.push(token.line);
        }
        if ((OPERATION_TAGS as readonly string[]).includes(loop.tags[column]!)) noteOperation(kept);
        else loop.columns[column]?.push(kept);
        loop.values += 1;
        loop.lastLine = token.line;
      } else {
        throw inputError(token.line, `the value "${cutText(token.text)}" has no tag`);
      }
    }
  }
  if (name === undefined) throw inputError(lastLine, "a CIF file starts with a data_ block header");
  if (pending !== undefined) throw inputError(pending.line, `the tag ${pending.tag} has no value`);
  closeLoop();

  // The cell: the three lengths, and the angles with 90 degrees for an angle that the file does not give.
  let cell: MoleculeCell | undefined;
  const lengths = LENGTH_TAGS.map((tag) => items.get(tag));
  if (lengths.every((value) => !isAbsent(value))) {
    const [a, b, c] = LENGTH_TAGS.map((tag, i) => {
      const value = numberOf(lengths[i], tag, lengths[i]!.line);
      if (!(value > 0)) throw inputError(lengths[i]!.line, `the cell length ${tag.slice(-1)} must be above 0`);
      return value;
    }) as [number, number, number];
    let angleLine = lengths[0]!.line;
    const [alpha, beta, gamma] = ANGLE_TAGS.map((tag) => {
      const item = items.get(tag);
      if (isAbsent(item)) return 90;
      angleLine = item.line;
      const value = numberOf(item, tag, item.line);
      if (!(value > 0 && value < 180)) throw inputError(item.line, `the cell angle ${tag.slice(12)} must be above 0 and under 180 degrees`);
      return value;
    }) as [number, number, number];
    const vectors = cellVectors(a, b, c, alpha, beta, gamma);
    if (vectors === undefined) throw inputError(angleLine, `the cell angles ${alpha}, ${beta} and ${gamma} make no cell`);
    cell = { a, b, c, alpha, beta, gamma, vectors };
  }

  // The atom sites: one atom for each row of the loop.
  const found: OpenLoop | undefined = sites;
  if (found === undefined) throw inputError(lastLine, "the block has no loop of atom sites");
  const columnOf = (tag: string): Kept[] | undefined => found.columns[found.tags.indexOf(tag)];
  const labels = columnOf(LABEL);
  const symbols = columnOf(SYMBOL);
  const fract = FRACT_TAGS.map(columnOf);
  const cartn = CARTN_TAGS.map(columnOf);
  const rowLines = found.rowLines!;
  const useFract = fract.every((column) => column !== undefined);
  if (!useFract && !cartn.every((column) => column !== undefined)) {
    throw inputError(found.line, "the loop of atom sites has no position: it needs the three fract tags or the three Cartn tags");
  }
  if (useFract && cell === undefined) throw inputError(rowLines[0]!, "fractional positions need the three cell lengths");
  const tags = useFract ? FRACT_TAGS : CARTN_TAGS;
  const positions = (useFract ? fract : cartn) as Kept[][];
  const atoms: MoleculeAtom[] = [];
  for (let row = 0; row < rowLines.length; row++) {
    const line = rowLines[row]!;
    const symbol = symbols?.[row];
    const label = labels?.[row];
    const element = (isAbsent(symbol) ? undefined : elementOfText(symbol.text)) ?? (isAbsent(label) ? undefined : elementOfText(label.text));
    if (element === undefined) {
      if (isAbsent(symbol) && isAbsent(label)) throw inputError(line, "the atom site has no type symbol and no label");
      throw inputError(line, `the atom site "${cutText((isAbsent(label) ? symbol! : label).text)}" gives no element`);
    }
    const [u, v, w] = tags.map((tag, i) => numberOf(positions[i]![row], TAG_NAMES[tag]!, positions[i]![row]!.line)) as [number, number, number];
    const [x, y, z] = useFract ? fractionalToCartesian(cell!.vectors, u, v, w) : [u, v, w];
    for (const value of [x, y, z]) {
      if (!(Math.abs(value) <= MAX_COORDINATE)) {
        throw new RenderError("E_LIMIT", `line ${line}: the position of the atom site is over the limit of ${MAX_COORDINATE}`, { limit: "unregistered", line });
      }
    }
    atoms.push({ element, x, y, z, ...(isAbsent(label) || label.text === "" ? {} : { label: cutText(label.text) }) });
  }

  // The symmetry: one warning when the file names a space group other than P 1 or an operation other than x,y,z.
  const groupName = GROUP_NAME_TAGS.some((tag) => {
    const item = items.get(tag);
    return !isAbsent(item) && item.text.replace(/\s+/g, "").toLowerCase() !== "p1";
  });
  const groupNumber = GROUP_NUMBER_TAGS.some((tag) => {
    const item = items.get(tag);
    return !isAbsent(item) && item.text.trim() !== "1";
  });
  if (groupName || groupNumber || otherOperation) {
    warnings.push("the file has a space group other than P 1 or a list of symmetry operations; the engine applies no symmetry operation and draws only the atoms that the file lists");
  }
  warnings.push(...unknownElementWarnings(atoms));
  const title = cutText(name);
  return { type: "cif", ...(title === "" ? {} : { title }), atoms, explicitBonds: [], ...(cell === undefined ? {} : { cell }), warnings };
}

/** The tags of the positions as the dictionary writes them, for a message. */
const TAG_NAMES: Readonly<Record<string, string>> = {
  _atom_site_fract_x: "_atom_site_fract_x",
  _atom_site_fract_y: "_atom_site_fract_y",
  _atom_site_fract_z: "_atom_site_fract_z",
  _atom_site_cartn_x: "_atom_site_Cartn_x",
  _atom_site_cartn_y: "_atom_site_Cartn_y",
  _atom_site_cartn_z: "_atom_site_Cartn_z",
};
