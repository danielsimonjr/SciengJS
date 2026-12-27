import { RenderError } from "../errors.ts";

/** The characters of one card. */
export const CARD_CHARS = 80;
/** The longest string that the CONTINUE convention can join, in characters. */
export const MAX_STRING_CHARS = 65536;

/** One card of a header. A comment card has no value. */
export interface FitsCard {
  /** The keyword of columns 1 to 8, with no blanks at its end. */
  keyword: string;
  /** The value of a value card: a string, a number or a logical value. */
  value?: string | number | boolean;
  /** The comment after the value, or the text of a comment card. */
  comment?: string;
}

/** A card as the reader holds it before the output. */
export interface ReadCard extends FitsCard {
  /** True when the value has no known form, so the value is the text of the value field. */
  unread?: true;
  /** True when the value is a string in quotes. The reader removes this mark after the header. */
  quoted?: true;
}

/** An integer with an optional sign. */
const INTEGER = /^[+-]?\d+$/;
/** A real number with an optional sign, fraction and exponent. No two quantifiers can match the same characters. */
const REAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EDed][+-]?\d+)?$/;

/** The keywords that never have a value. */
const COMMENT_KEYWORDS: ReadonlySet<string> = new Set(["COMMENT", "HISTORY", ""]);

/** A string in quotes, with the position after its closing quote. */
interface QuotedString {
  text: string;
  end: number;
}

/**
 * Reads a string that starts with the quote at `start`. Two quotes in a row are one quote of the string. The result is
 * undefined when the field ends before a closing quote.
 */
function readQuoted(field: string, start: number): QuotedString | undefined {
  let text = "";
  let at = start + 1;
  while (at < field.length) {
    const ch = field[at]!;
    if (ch !== "'") {
      text += ch;
      at += 1;
    } else if (field[at + 1] === "'") {
      text += "'";
      at += 2;
    } else {
      return { text: text.trimEnd(), end: at + 1 };
    }
  }
  return undefined;
}

/** The position of the first character of the field that is not a blank, or the length of the field. */
function skipBlanks(field: string): number {
  let at = 0;
  while (at < field.length && field[at] === " ") at += 1;
  return at;
}

/** The comment after a value: the text after the first slash, with no blanks around it. A text with no slash is the comment too. */
function commentAfter(rest: string): string {
  const text = rest.trim();
  return text.startsWith("/") ? text.slice(1).trim() : text;
}

/** Adds the comment to the card when the comment has a character. */
function withComment(target: ReadCard, comment: string): ReadCard {
  if (comment !== "") target.comment = comment;
  return target;
}

/**
 * Reads one card of 80 characters. A card with `=` in column 9 and a blank in column 10 is a value card, unless its
 * keyword is COMMENT, HISTORY or blank. Each other card is a comment card: its text from column 9 is the comment. A
 * string with no closing quote rejects with E_INPUT, and the message starts with `where`. A value with no known form
 * stays as its text, and the card gets the mark `unread`.
 */
export function readCard(text: string, where: string): ReadCard {
  const keyword = text.slice(0, 8).trimEnd();
  if (COMMENT_KEYWORDS.has(keyword) || text[8] !== "=" || text[9] !== " ") {
    return withComment({ keyword }, text.slice(8).trim());
  }
  const field = text.slice(10);
  const start = skipBlanks(field);
  if (field[start] === "'") {
    const quoted = readQuoted(field, start);
    if (quoted === undefined) throw new RenderError("E_INPUT", `${where}: the string of ${keyword} has no closing quote`);
    return withComment({ keyword, value: quoted.text, quoted: true }, commentAfter(field.slice(quoted.end)));
  }
  const slash = field.indexOf("/");
  const token = (slash < 0 ? field : field.slice(0, slash)).trim();
  const out = withComment({ keyword }, slash < 0 ? "" : field.slice(slash + 1).trim());
  if (token === "") return out;
  if (token === "T" || token === "F") return { ...out, value: token === "T" };
  if (INTEGER.test(token)) {
    const value = Number(token);
    return Number.isSafeInteger(value) ? { ...out, value } : { ...out, value: token, unread: true };
  }
  if (REAL.test(token)) {
    const value = Number(token.replace(/[Dd]/, "E"));
    return Number.isFinite(value) ? { ...out, value } : { ...out, value: token, unread: true };
  }
  return { ...out, value: token, unread: true };
}

/**
 * Applies the CONTINUE convention. When `previous` holds a string that ends with `&`, and `text` is a CONTINUE card
 * with a string, the function removes the `&`, adds the string and joins the comments with one blank. It then returns
 * true. In each other case the function changes nothing and returns false. A joined string of more than
 * MAX_STRING_CHARS characters rejects with E_LIMIT.
 */
export function continueString(previous: ReadCard | undefined, text: string, where: string): boolean {
  if (previous === undefined || previous.quoted !== true || typeof previous.value !== "string" || !previous.value.endsWith("&")) return false;
  if (text.slice(0, 8) !== "CONTINUE") return false;
  const field = text.slice(8);
  const start = skipBlanks(field);
  if (field[start] !== "'") return false;
  const quoted = readQuoted(field, start);
  if (quoted === undefined) throw new RenderError("E_INPUT", `${where}: the string of CONTINUE has no closing quote`);
  const joined = previous.value.slice(0, -1) + quoted.text;
  if (joined.length > MAX_STRING_CHARS) {
    throw new RenderError("E_LIMIT", `${where}: the string of ${previous.keyword} has more than ${MAX_STRING_CHARS} characters`, { limit: "unregistered" });
  }
  previous.value = joined;
  const comment = commentAfter(field.slice(quoted.end));
  if (comment !== "") previous.comment = previous.comment === undefined ? comment : `${previous.comment} ${comment}`;
  return true;
}
