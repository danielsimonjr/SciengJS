/**
 * The parser of the Modelica stage. It reads the subset of the design: the classes, the component clauses, the
 * `extends` clauses and the `connect` equations. It keeps a modification, a condition and a description as text, and it
 * skips each construct of the skip list with a warning. It evaluates nothing and opens nothing.
 */
import { inputError, RenderError } from "../errors.ts";
import { MAX_NESTING, nestingError } from "../nesting.ts";
import { MODELICA_CLASS_MAX } from "../options.ts";
import { readPlacement, UNREADABLE, type Placement } from "./annotation.ts";
import { MAX_MODELICA_TOKENS, stringValue, tokenize, type Token } from "./tokens.ts";

/** The most characters of a kept text. A longer text is cut and ends with three points. */
export const MAX_MODELICA_TEXT = 256;
/** The most characters of a name with its parts, and of the full name of a class. */
export const MAX_MODELICA_PATH = MODELICA_CLASS_MAX;

/** The kinds of a class that the parser reads. */
export const CLASS_KINDS = ["class", "model", "block", "connector", "package", "record", "function", "type"] as const;
/** One kind of a class. */
export type ModelicaKind = (typeof CLASS_KINDS)[number];

/** One component of a class. An array of components is one component. */
export interface ModelicaComponent {
  name: string;
  /** The type name as the source writes it, with the subscripts of the type. The engine does not look it up. */
  type: string;
  /** The type prefixes of the clause, for example `parameter`. */
  prefixes: string[];
  /** The subscripts of the component as text, with the brackets. */
  subscripts?: string;
  /** The modification as text. The engine never evaluates it. */
  modification?: string;
  /** The condition after `if` as text. The engine never evaluates it. */
  condition?: string;
  description?: string;
  /** True for a component of a `protected` list. */
  protected: boolean;
  /** The placement of the annotation, when the reader can read it. */
  placement?: Placement;
  line: number;
  column: number;
}

/** One end of a `connect`. */
export interface ModelicaReference {
  /** The first identifier of the reference. */
  component: string;
  /** The text after the first identifier, without its first point. The text is empty for a reference with one identifier. */
  port: string;
  /** False when the class does not declare the component. Only a class with an `extends` clause can have such an end. */
  declared: boolean;
  line: number;
  column: number;
}

/** One `connect` equation. */
export interface ModelicaConnect {
  from: ModelicaReference;
  to: ModelicaReference;
  /** True for a `connect` in a `for`, `if` or `when` equation. */
  conditional: boolean;
  line: number;
  column: number;
}

/** One `extends` clause. */
export interface ModelicaExtends {
  /** The name of the base as the source writes it. */
  name: string;
  modification?: string;
  line: number;
  column: number;
}

/** One class. */
export interface ModelicaClass {
  kind: ModelicaKind;
  name: string;
  /** The name with the names of the classes around it, for example `Plant.Tank`. */
  qualified: string;
  /** The class prefixes, for example `partial`. */
  prefixes: string[];
  description?: string;
  /** The text after `=` of a short class. */
  definition?: string;
  bases: ModelicaExtends[];
  components: ModelicaComponent[];
  connects: ModelicaConnect[];
  classes: ModelicaClass[];
  line: number;
  column: number;
}

/** A parsed source. */
export interface ModelicaModel {
  /** The name of the `within` clause. The text is empty for a clause with no name. */
  within?: string;
  classes: ModelicaClass[];
  warnings: string[];
}

/** The kinds of a warning, in the order of the warning list. */
const SKIP_TEXTS = {
  import: "the engine skips each import clause",
  equation: "the engine skips each equation that is not a connect",
  algorithm: "the engine skips each algorithm section",
  external: "the engine skips each external clause and opens no library",
  annotation: "the engine reads only the Placement of an annotation",
  conditional: "a connect in a for, if or when equation gives one edge",
  undeclared: "a connect names a component that its class does not declare, and a base class can declare it",
  placement: "the engine cannot read the Placement of a component",
} as const;
type SkipKind = keyof typeof SKIP_TEXTS;

const CLASS_START: ReadonlySet<string> = new Set([...CLASS_KINDS, "encapsulated", "partial", "expandable", "pure", "impure", "operator"]);
const ELEMENT_PREFIXES: ReadonlySet<string> = new Set(["redeclare", "final", "inner", "outer", "replaceable"]);
const TYPE_PREFIXES: ReadonlySet<string> = new Set(["flow", "stream", "discrete", "parameter", "constant", "input", "output"]);
const FRAME_WORDS: ReadonlySet<string> = new Set(["for", "if", "when", "while"]);
const SECTION_WORDS: ReadonlySet<string> = new Set(["public", "protected", "equation", "algorithm", "external", "annotation"]);
/** The keywords that do not end an operand. A string after one of them is a part of the expression. */
const OPERATOR_WORDS: ReadonlySet<string> = new Set(["if", "then", "else", "elseif", "and", "or", "not"]);

/** True for the keyword `word`. Only a keyword token has the text of a keyword: a quoted identifier and a string keep their quotes. */
const isWord = (t: Token | undefined, word: string): boolean => t !== undefined && t.text === word;
const isSymbol = (t: Token | undefined, symbol: string): boolean => t !== undefined && t.kind === "symbol" && t.text === symbol;
const isIdent = (t: Token | undefined): boolean => t !== undefined && (t.kind === "name" || t.kind === "quoted");
const isOpen = (t: Token): boolean => t.kind === "symbol" && (t.text === "(" || t.text === "[" || t.text === "{");
const isClose = (t: Token): boolean => t.kind === "symbol" && (t.text === ")" || t.text === "]" || t.text === "}");

/** True for a token that can end an operand: a name, a number, a string, a closing bracket and a keyword such as `true`. */
function endsOperand(t: Token): boolean {
  if (t.kind === "symbol") return isClose(t);
  return t.kind !== "keyword" || !OPERATOR_WORDS.has(t.text);
}

/** Cuts a kept text at the limit, and changes each control character to a space. */
function kept(text: string): string {
  const clean = text.replace(/[\u0000-\u001f\u007f]/g, " ");
  return clean.length > MAX_MODELICA_TEXT ? `${clean.slice(0, MAX_MODELICA_TEXT)}...` : clean;
}

/**
 * Parses a Modelica source. A fault rejects with E_INPUT, a construct outside the subset rejects with E_UNSUPPORTED and
 * a limit rejects with E_LIMIT. Each rejection has a line and a column. The warnings name each kind of skipped text.
 */
export function parseModelica(source: string, maxTokens: number = MAX_MODELICA_TOKENS): ModelicaModel {
  const tokens = tokenize(source, maxTokens);
  let pos = 0;
  const skips = new Map<SkipKind, { line: number; count: number }>();

  /** An E_INPUT error at a token, or at the last token of the source when the token list has ended. */
  const fault = (message: string, token: Token | undefined = tokens[pos]): RenderError => {
    const where = token ?? tokens[tokens.length - 1];
    return where === undefined ? inputError(1, message, 1) : inputError(where.line, message, where.column);
  };
  const skipped = (kind: SkipKind, token: { line: number }): void => {
    const entry = skips.get(kind);
    if (entry === undefined) skips.set(kind, { line: token.line, count: 1 });
    else entry.count += 1;
  };
  const expectSymbol = (symbol: string): void => {
    if (!isSymbol(tokens[pos], symbol)) throw fault(`expected "${symbol}"`);
    pos += 1;
  };
  /** Reads one identifier. `what` names its role in the message. */
  const ident = (what: string): Token => {
    const t = tokens[pos];
    if (isIdent(t)) {
      pos += 1;
      return t!;
    }
    if (t !== undefined && t.kind === "keyword") throw fault(`the keyword ${t.text} cannot be ${what}`);
    throw fault(`expected ${what}`);
  };
  /** The tokens from `from` up to `to` as one text, with one space where the source has a gap between two tokens. */
  const textOf = (from: number, to: number): string => {
    let out = "";
    for (let i = from; i < to && out.length <= MAX_MODELICA_TEXT; i += 1) {
      const t = tokens[i]!;
      const before = tokens[i - 1]!;
      if (i > from && t.offset > before.offset + before.text.length) out += " ";
      out += t.text;
    }
    return kept(out);
  };
  /** Moves past the bracket at the position and its content. The tokenizer has checked the balance. */
  const skipBrackets = (): void => {
    let depth = 0;
    do {
      const t = tokens[pos]!;
      if (isOpen(t)) depth += 1;
      else if (isClose(t)) depth -= 1;
      pos += 1;
    } while (depth > 0);
  };
  /** Moves to the next `;` outside each bracket. The position is then at the `;`. */
  const toSemicolon = (start: Token): void => {
    let depth = 0;
    for (; pos < tokens.length; pos += 1) {
      const t = tokens[pos]!;
      if (isOpen(t)) depth += 1;
      else if (isClose(t)) depth -= 1;
      else if (depth === 0 && isSymbol(t, ";")) return;
    }
    throw fault("the statement is not closed by ;", start);
  };
  /** Skips a statement up to its `;` and past it. */
  const skipStatement = (): void => {
    toSemicolon(tokens[pos]!);
    pos += 1;
  };
  /** Reads a name with its parts. A point before the first part is permitted. `what` names the role of the name. */
  const name = (what: string): string => {
    const start = tokens[pos];
    let text = "";
    if (isSymbol(start, ".")) {
      text = ".";
      pos += 1;
    }
    text += ident(what).text;
    while (isSymbol(tokens[pos], ".")) {
      pos += 1;
      text += `.${ident("a part of a name").text}`;
    }
    if (text.length > MAX_MODELICA_PATH) throw pathError(start!);
    return text;
  };
  const pathError = (token: Token): RenderError =>
    new RenderError("E_LIMIT", `a name is longer than ${MAX_MODELICA_PATH} characters`, { limit: "unregistered", line: token.line, column: token.column });
  /** Reads a description: a string, or strings that `+` joins. */
  const description = (): string | undefined => {
    const t = tokens[pos];
    if (t === undefined || t.kind !== "string") return undefined;
    let text = stringValue(t);
    pos += 1;
    while (isSymbol(tokens[pos], "+") && tokens[pos + 1]?.kind === "string") {
      text += stringValue(tokens[pos + 1]!);
      pos += 2;
    }
    return kept(text);
  };
  /** Skips an annotation and counts it. Returns the range of the tokens in its brackets. */
  const annotation = (): [number, number] => {
    skipped("annotation", tokens[pos]!);
    pos += 1;
    if (!isSymbol(tokens[pos], "(")) throw fault('expected "("');
    const from = pos + 1;
    skipBrackets();
    return [from, pos - 1];
  };
  /**
   * Moves past one expression. The expression ends outside each bracket at a `,`, at a `;`, at `annotation` or
   * `constrainedby`, at a string that follows an operand, and at an `if` that is not the start of an expression.
   */
  const expression = (): void => {
    const start = pos;
    let depth = 0;
    for (; pos < tokens.length; pos += 1) {
      const t = tokens[pos]!;
      if (isOpen(t)) depth += 1;
      else if (isClose(t)) depth -= 1;
      if (depth > 0) continue;
      if (isSymbol(t, ",") || isSymbol(t, ";") || isWord(t, "annotation") || isWord(t, "constrainedby")) break;
      if (pos === start) continue;
      const before = tokens[pos - 1]!;
      if (t.kind === "string" && endsOperand(before)) break;
      if (isWord(t, "if") && !isWord(before, "then") && !isWord(before, "else")) break;
    }
    if (pos === start) throw fault("expected an expression");
    if (pos >= tokens.length) throw fault("the statement is not closed by ;", tokens[start]);
  };

  /** Reads the declarations of one component clause, after the type. */
  const declarations = (cls: ModelicaClass, declared: Set<string>, type: string, prefixes: string[], isProtected: boolean): void => {
    for (;;) {
      const id = ident("the name of a component");
      declare(cls.name, declared, id);
      const component: ModelicaComponent = { name: id.text, type, prefixes, protected: isProtected, line: id.line, column: id.column };
      if (isSymbol(tokens[pos], "[")) {
        const from = pos;
        skipBrackets();
        component.subscripts = textOf(from, pos);
      }
      const from = pos;
      if (isSymbol(tokens[pos], "(")) skipBrackets();
      if (isSymbol(tokens[pos], "=") || isSymbol(tokens[pos], ":=")) {
        pos += 1;
        expression();
      }
      if (pos > from) component.modification = textOf(from, pos);
      if (isWord(tokens[pos], "if")) {
        pos += 1;
        const start = pos;
        expression();
        component.condition = textOf(start, pos);
      }
      const text = description();
      if (text !== undefined) component.description = text;
      if (isWord(tokens[pos], "annotation")) {
        const [start, end] = annotation();
        const placement = readPlacement(tokens, start, end);
        if (placement === UNREADABLE) skipped("placement", id);
        else if (placement !== undefined) component.placement = placement;
      }
      cls.components.push(component);
      if (!isSymbol(tokens[pos], ",")) return;
      pos += 1;
    }
  };

  /** Reads one reference of a `connect`. */
  const reference = (): ModelicaReference => {
    const id = ident("a component of a connect");
    const from = pos;
    if (isSymbol(tokens[pos], "[")) skipBrackets();
    while (isSymbol(tokens[pos], ".")) {
      pos += 1;
      ident("a port of a connect");
      if (isSymbol(tokens[pos], "[")) skipBrackets();
    }
    return { component: id.text, port: textOf(from, pos).replace(/^\./, ""), declared: true, line: id.line, column: id.column };
  };

  /** Moves past the header of a `for` or `while` frame, up to and past its `loop`. */
  const toLoop = (frame: Token): void => {
    let depth = 0;
    for (; pos < tokens.length; pos += 1) {
      const t = tokens[pos]!;
      if (isOpen(t)) depth += 1;
      else if (isClose(t)) depth -= 1;
      else if (depth === 0 && isSymbol(t, ";")) break;
      else if (depth === 0 && isWord(t, "loop")) {
        pos += 1;
        return;
      }
    }
    throw fault(`the ${frame.text} has no loop`, frame);
  };
  /** Moves past a condition, up to and past its `then`. An `if` or an `elseif` in the condition has its own `then`. */
  const toThen = (frame: Token): void => {
    let depth = 0;
    let open = 1;
    for (; pos < tokens.length; pos += 1) {
      const t = tokens[pos]!;
      if (isOpen(t)) depth += 1;
      else if (isClose(t)) depth -= 1;
      if (depth > 0) continue;
      if (isSymbol(t, ";")) break;
      if (isWord(t, "if") || isWord(t, "elseif")) open += 1;
      else if (isWord(t, "then")) {
        open -= 1;
        if (open === 0) {
          pos += 1;
          return;
        }
      }
    }
    throw fault(`the ${frame.text} has no then`, frame);
  };

  /** True at a token that ends a section: a section keyword, or an `end` that closes no frame. */
  const endsSection = (t: Token): boolean => {
    if (t.kind !== "keyword") return false;
    if (SECTION_WORDS.has(t.text) || t.text === "end") return true;
    return t.text === "initial" && (isWord(tokens[pos + 1], "equation") || isWord(tokens[pos + 1], "algorithm"));
  };

  /** Reads one equation section or one algorithm section. The section ends before the token that starts the next part. */
  const section = (cls: ModelicaClass, isEquation: boolean): void => {
    const frames: Token[] = [];
    for (;;) {
      const t = tokens[pos];
      const top = frames[frames.length - 1];
      if (t === undefined) {
        if (top === undefined) return;
        throw fault(`the ${top.text} of line ${top.line} is not closed`);
      }
      const next = tokens[pos + 1];
      if (isWord(t, "end") && next !== undefined && next.kind === "keyword" && FRAME_WORDS.has(next.text)) {
        if (top === undefined) throw fault(`the end ${next.text} closes no frame`);
        if (top.text !== next.text) throw fault(`the end ${next.text} does not close the ${top.text} of line ${top.line}`);
        frames.pop();
        pos += 2;
        expectSymbol(";");
      } else if (endsSection(t)) {
        if (top === undefined) return;
        throw fault(`the ${top.text} of line ${top.line} is not closed`);
      } else if (isWord(t, "for") || isWord(t, "while")) {
        frames.push(t);
        pos += 1;
        toLoop(t);
      } else if (isWord(t, "if") || isWord(t, "when")) {
        frames.push(t);
        pos += 1;
        toThen(t);
      } else if (isWord(t, "elseif") || isWord(t, "elsewhen") || isWord(t, "else")) {
        const owner = t.text === "elsewhen" ? "when" : "if";
        if (top === undefined || top.text !== owner) throw fault(`the ${t.text} has no ${owner}`);
        pos += 1;
        if (t.text !== "else") toThen(t);
      } else if (isEquation && isWord(t, "connect") && isSymbol(next, "(")) {
        pos += 2;
        const from = reference();
        expectSymbol(",");
        const to = reference();
        expectSymbol(")");
        description();
        if (isWord(tokens[pos], "annotation")) annotation();
        expectSymbol(";");
        if (top !== undefined) skipped("conditional", t);
        cls.connects.push({ from, to, conditional: top !== undefined, line: t.line, column: t.column });
      } else {
        if (isEquation) skipped("equation", t);
        skipStatement();
      }
    }
  };

  /** Records a name of a class. A name that the class has already rejects. `owner` is undefined for the source. */
  const declare = (owner: string | undefined, declared: Set<string>, id: Token): void => {
    if (declared.has(id.text)) throw fault(`${owner === undefined ? "the source" : `the class ${owner}`} declares ${id.text} two times`, id);
    declared.add(id.text);
  };

  /** Reads the elements and the sections of a long class, up to its `end`. */
  const body = (cls: ModelicaClass, depth: number): void => {
    const declared = new Set<string>();
    let isProtected = false;
    for (;;) {
      const t = tokens[pos];
      if (t === undefined) throw fault(`the class ${cls.name} is not closed by end`);
      if (isWord(t, "end")) break;
      if (isWord(t, "public") || isWord(t, "protected")) {
        isProtected = t.text === "protected";
        pos += 1;
      } else if (isWord(t, "equation") || isWord(t, "algorithm") || isWord(t, "initial")) {
        pos += 1;
        let word = t;
        if (t.text === "initial") {
          word = tokens[pos]!;
          if (!isWord(word, "equation") && !isWord(word, "algorithm")) throw fault("expected equation or algorithm after initial");
          pos += 1;
        }
        if (word.text === "algorithm") skipped("algorithm", t);
        section(cls, word.text === "equation");
      } else if (isWord(t, "external")) {
        skipped("external", t);
        skipStatement();
      } else if (isWord(t, "annotation")) {
        annotation();
        expectSymbol(";");
      } else if (isWord(t, "import")) {
        skipped("import", t);
        skipStatement();
      } else if (isWord(t, "extends")) {
        pos += 1;
        const start = tokens[pos];
        const base: ModelicaExtends = { name: name("the name of a base class"), line: start!.line, column: start!.column };
        if (isSymbol(tokens[pos], "(")) {
          const from = pos;
          skipBrackets();
          base.modification = textOf(from, pos);
        }
        if (isWord(tokens[pos], "annotation")) annotation();
        expectSymbol(";");
        cls.bases.push(base);
      } else {
        while (tokens[pos] !== undefined && tokens[pos]!.kind === "keyword" && ELEMENT_PREFIXES.has(tokens[pos]!.text)) pos += 1;
        const first = tokens[pos];
        if (first !== undefined && first.kind === "keyword" && CLASS_START.has(first.text)) {
          cls.classes.push(classDefinition(cls.qualified, declared, depth + 1));
        } else {
          const prefixes: string[] = [];
          while (tokens[pos] !== undefined && tokens[pos]!.kind === "keyword" && TYPE_PREFIXES.has(tokens[pos]!.text)) {
            prefixes.push(tokens[pos]!.text);
            pos += 1;
          }
          const start = tokens[pos];
          if (!isIdent(start) && !isSymbol(start, ".")) {
            throw fault(start === undefined ? `the class ${cls.name} is not closed by end` : `the token "${start.text}" cannot start an element`);
          }
          let type = name("the name of a type");
          if (isSymbol(tokens[pos], "[")) {
            const from = pos;
            skipBrackets();
            type += textOf(from, pos);
          }
          declarations(cls, declared, type, prefixes, isProtected);
        }
        if (isWord(tokens[pos], "constrainedby")) toSemicolon(tokens[pos]!);
        expectSymbol(";");
      }
    }
    const names = new Set(cls.components.map((component) => component.name));
    for (const connect of cls.connects) {
      for (const end of [connect.from, connect.to]) {
        if (names.has(end.component)) continue;
        if (cls.bases.length === 0) {
          throw inputError(end.line, `the connect names the component ${end.component}, and the class ${cls.name} does not declare it`, end.column);
        }
        end.declared = false;
        skipped("undeclared", end);
      }
    }
  };

  /** Reads one class. The position is at its first prefix or at its kind. The class ends before its `;`. */
  const classDefinition = (scope: string | undefined, declared: Set<string>, depth: number): ModelicaClass => {
    const start = tokens[pos]!;
    if (depth > MAX_NESTING) throw nestingError("Modelica classes", start.line, start.column);
    const prefixes: string[] = [];
    while (isWord(tokens[pos], "encapsulated") || isWord(tokens[pos], "partial")) {
      prefixes.push(tokens[pos]!.text);
      pos += 1;
    }
    let word = tokens[pos];
    if (isWord(word, "operator")) {
      throw new RenderError("E_UNSUPPORTED", "the engine reads no operator class", { line: word!.line, column: word!.column });
    }
    if (isWord(word, "expandable") || isWord(word, "pure") || isWord(word, "impure")) {
      const kind = word!.text === "expandable" ? "connector" : "function";
      prefixes.push(word!.text);
      pos += 1;
      word = tokens[pos];
      if (!isWord(word, kind)) throw fault(`expected the keyword "${kind}"`);
    }
    if (word === undefined || !(CLASS_KINDS as readonly string[]).includes(word.text)) {
      throw fault("expected the kind of a class");
    }
    pos += 1;
    const after = tokens[pos];
    if (isWord(after, "extends")) {
      throw new RenderError("E_UNSUPPORTED", "the engine reads no class extends", { line: after!.line, column: after!.column });
    }
    const id = ident("the name of a class");
    declare(scope, declared, id);
    const qualified = scope === undefined ? id.text : `${scope}.${id.text}`;
    if (qualified.length > MAX_MODELICA_PATH) throw pathError(id);
    const cls: ModelicaClass = {
      kind: word.text as ModelicaKind,
      name: id.text,
      qualified,
      prefixes,
      bases: [],
      components: [],
      connects: [],
      classes: [],
      line: start.line,
      column: start.column,
    };
    if (isSymbol(tokens[pos], "=")) {
      pos += 1;
      const from = pos;
      toSemicolon(tokens[pos - 1]!);
      if (pos === from) throw fault(`expected the definition of the class ${id.text}`);
      cls.definition = textOf(from, pos);
      return cls;
    }
    const text = description();
    if (text !== undefined) cls.description = text;
    body(cls, depth);
    pos += 1;
    const closer = tokens[pos];
    if (!isIdent(closer)) throw fault("expected the name of the class after end");
    if (closer!.text !== id.text) throw fault(`the end names ${closer!.text}, and the class is ${id.text}`);
    pos += 1;
    return cls;
  };

  const model: ModelicaModel = { classes: [], warnings: [] };
  if (isWord(tokens[pos], "within")) {
    pos += 1;
    model.within = isSymbol(tokens[pos], ";") ? "" : name("the name of the within clause");
    expectSymbol(";");
  }
  const top = new Set<string>();
  while (pos < tokens.length) {
    if (isWord(tokens[pos], "final")) pos += 1;
    if (pos >= tokens.length) throw fault("expected the kind of a class");
    model.classes.push(classDefinition(undefined, top, 1));
    expectSymbol(";");
  }
  if (model.classes.length === 0) throw fault("the source holds no class");
  for (const kind of Object.keys(SKIP_TEXTS) as SkipKind[]) {
    const entry = skips.get(kind);
    if (entry !== undefined) model.warnings.push(`line ${entry.line}: ${SKIP_TEXTS[kind]} (${entry.count} in the source)`);
  }
  return model;
}
