/**
 * The reader of a Well-Known Text source of the design section "WKT and GPX". The reader makes one pass over the
 * text and keeps no list of tokens. Each fault has the line and the column of its token. The result is the model of
 * the GeoJSON reader, so the map stage draws it with no change.
 */
import { stageError, type ErrorLimit } from "../errors.ts";
import { count } from "../scan-work.ts";
import { shownName } from "../xml/strict.ts";
import { addPosition, addSpan, finishMap, newCounts, rangeMessage } from "./collect.ts";
import { MAX_COLLECTION_NESTING, MAX_FEATURES, MAX_LINE_POSITIONS, MAX_POSITIONS, type GeoData, type GeoFeature, type GeoShape, type GeometryType } from "./reader.ts";

/** The most characters of one number of a WKT source. */
export const MAX_WKT_NUMBER_CHARS = 64;

/** The keywords of the geometry types that the reader takes, with the name of each type in the counts. */
const KEYWORDS: Readonly<Record<string, GeometryType>> = {
  POINT: "Point",
  LINESTRING: "LineString",
  POLYGON: "Polygon",
  MULTIPOINT: "MultiPoint",
  MULTILINESTRING: "MultiLineString",
  MULTIPOLYGON: "MultiPolygon",
  GEOMETRYCOLLECTION: "GeometryCollection",
};
/** The keywords of the geometry types of the standard that the stage does not draw. */
const NOT_DRAWN: readonly string[] = ["CIRCULARSTRING", "COMPOUNDCURVE", "CURVEPOLYGON", "MULTICURVE", "MULTISURFACE", "POLYHEDRALSURFACE", "TIN", "TRIANGLE"];
/** The tags of a keyword, the longest first, with the number of the ordinates of a position. */
const TAGS: readonly (readonly [string, number])[] = [["ZM", 4], ["Z", 3], ["M", 3]];
/** A number of WKT: an optional sign, digits with an optional decimal point, and an optional exponent. */
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
/** The number of an SRID prefix: one to nine digits. */
const SRID = /^\d{1,9}$/;

/** The kind of a token. A single character is its own kind. */
type TokenKind = "word" | "number" | "(" | ")" | "," | ";" | "=" | "end";

const isLetter = (code: number): boolean => (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
const isDigit = (code: number): boolean => code >= 48 && code <= 57;
/** A character that starts a number: a digit, a sign or a decimal point. */
const startsNumber = (code: number): boolean => isDigit(code) || code === 43 || code === 45 || code === 46;

/**
 * Reads one WKT source: one or more geometries, each on its own lines, with an optional prefix `SRID=4326;`. A
 * fault of the source rejects with E_INPUT, an SRID other than 4326 and a geometry type that the stage does not draw
 * with E_UNSUPPORTED, and a limit with E_LIMIT. Each error has the line and the column of its token.
 */
export function readWkt(source: string): GeoData {
  const end = source.length;
  count(end);
  const counts = newCounts();
  /** The number of the geometries with a tag Z, M or ZM. */
  let tagged = 0;
  let at = 0;
  let line = 1;
  let lineStart = 0;
  let kind: TokenKind = "end";
  let text = "";
  let tokenLine = 1;
  let tokenColumn = 1;
  /** The line of the token before the current token. */
  let lineBefore = 0;

  const failAt = (code: "E_INPUT" | "E_UNSUPPORTED" | ErrorLimit, atLine: number, atColumn: number, message: string): never => {
    throw stageError(code, `line ${atLine}, column ${atColumn}: ${message}`, { line: atLine, column: atColumn });
  };
  /** Rejects at the current token. */
  const fail = (message: string, code: "E_INPUT" | "E_UNSUPPORTED" | ErrorLimit = "E_INPUT"): never => failAt(code, tokenLine, tokenColumn, message);
  /** The current token, for a message. */
  const found = (): string => (kind === "end" ? "the end of the source" : `"${shownName(text)}"`);
  const need = (what: string): never => fail(`${what} is necessary here, and the source has ${found()}`);

  /** Reads the next token into `kind` and `text`. */
  const next = (): void => {
    lineBefore = tokenLine;
    for (; at < end; at += 1) {
      const code = source.charCodeAt(at);
      if (code === 10) {
        line += 1;
        lineStart = at + 1;
      } else if (code !== 32 && code !== 9 && code !== 13) {
        break;
      }
    }
    tokenLine = line;
    tokenColumn = at - lineStart + 1;
    if (at >= end) {
      kind = "end";
      text = "";
      return;
    }
    const start = at;
    const code = source.charCodeAt(at);
    if (code === 40 || code === 41 || code === 44 || code === 59 || code === 61) {
      at += 1;
      text = source[start] as string;
      kind = text as TokenKind;
    } else if (isLetter(code)) {
      while (at < end && isLetter(source.charCodeAt(at))) at += 1;
      kind = "word";
      text = source.slice(start, at);
    } else if (startsNumber(code)) {
      while (at < end) {
        const part = source.charCodeAt(at);
        if (!isLetter(part) && !startsNumber(part)) break;
        if (at - start >= MAX_WKT_NUMBER_CHARS) fail(`a number is longer than ${MAX_WKT_NUMBER_CHARS} characters`, "unregistered");
        at += 1;
      }
      kind = "number";
      text = source.slice(start, at);
    } else {
      fail(`the character U+${code.toString(16).toUpperCase().padStart(4, "0")} is not part of a WKT token`);
    }
  };

  /** Reads the number of the current token and goes to the next token. */
  const ordinate = (): number => {
    if (!NUMBER.test(text)) fail(`the text "${shownName(text)}" is not a number of WKT`);
    const value = Number(text);
    if (!Number.isFinite(value)) fail(`the number ${text} is not finite`);
    next();
    return value;
  };

  /** Reads one position of `size` ordinates into a flat list. The reader drops each ordinate after the second. */
  const position = (size: number, out: number[]): void => {
    const atLine = tokenLine;
    const atColumn = tokenColumn;
    if (kind !== "number") need("a number");
    const lon = ordinate();
    let lat = 0;
    for (let index = 1; index < size; index += 1) {
      if (kind === ")" || kind === ",") fail(`a position of this geometry has exactly ${size} numbers`);
      if (kind !== "number") need("a number");
      const value = ordinate();
      if (index === 1) lat = value;
    }
    if (kind === "number") fail(`a position of this geometry has exactly ${size} numbers`);
    const range = rangeMessage(lon, lat);
    if (range !== undefined) failAt("E_INPUT", atLine, atColumn, range);
    counts.positions += 1;
    if (counts.positions > MAX_POSITIONS) failAt("unregistered", atLine, atColumn, `the source has more than ${MAX_POSITIONS} positions`);
    addPosition(counts, lon, lat, out);
  };

  /** Reads a list in parentheses: one or more items with a comma between them. The current token is the `(`. */
  const list = (item: () => void): void => {
    if (kind !== "(") need('"("');
    next();
    for (;;) {
      item();
      if (kind === ")") break;
      if (kind !== ",") need('"," or ")"');
      next();
    }
    next();
  };

  /** Reads the positions of one line or of one ring. The list has `least` or more positions. */
  const lineBody = (size: number, least: number, what: string): number[] => {
    const atLine = tokenLine;
    const atColumn = tokenColumn;
    const flat: number[] = [];
    list(() => {
      if (flat.length >= 2 * MAX_LINE_POSITIONS) fail(`a ring or a line has more than ${MAX_LINE_POSITIONS} positions`, "unregistered");
      position(size, flat);
    });
    if (flat.length < 2 * least) failAt("E_INPUT", atLine, atColumn, what);
    return flat;
  };

  const lineShape = (size: number, shapes: GeoShape[]): void => {
    const flat = lineBody(size, 2, "a line needs two or more positions");
    addSpan(counts, flat);
    shapes.push({ kind: "line", rings: [flat] });
  };

  const polygonShape = (size: number, shapes: GeoShape[]): void => {
    const rings: number[][] = [];
    list(() => {
      const atLine = tokenLine;
      const atColumn = tokenColumn;
      const flat = lineBody(size, 4, "a ring needs four or more positions");
      const last = flat.length - 2;
      if (flat[0] !== flat[last] || flat[1] !== flat[last + 1]) failAt("E_INPUT", atLine, atColumn, "the first position of a ring must be equal to its last position");
      rings.push(flat);
    });
    addSpan(counts, rings[0] as number[]);
    shapes.push({ kind: "polygon", rings });
  };

  const pointShape = (size: number, shapes: GeoShape[]): void => {
    const flat: number[] = [];
    position(size, flat);
    shapes.push({ kind: "point", rings: [flat] });
  };

  /** Reads the `)` after one position. */
  const close = (): void => {
    if (kind !== ")") need('")"');
    next();
  };

  /** Reads one geometry and adds its shapes. `level` is the number of the GEOMETRYCOLLECTION geometries around it. */
  const geometry = (level: number, shapes: GeoShape[]): void => {
    if (kind !== "word") need("a geometry keyword");
    let name = text.toUpperCase();
    if (name === "SRID") fail(level === 0 ? "a geometry has no more than one SRID prefix" : "an SRID prefix is permitted only before a geometry of the top level");
    let size = 0;
    if (KEYWORDS[name] === undefined && !NOT_DRAWN.includes(name)) {
      for (const [tag, ordinates] of TAGS) {
        const stem = name.endsWith(tag) ? name.slice(0, -tag.length) : "";
        if (KEYWORDS[stem] !== undefined || NOT_DRAWN.includes(stem)) {
          name = stem;
          size = ordinates;
          break;
        }
      }
    }
    if (NOT_DRAWN.includes(name)) fail(`the geometry type ${name} is not supported`, "E_UNSUPPORTED");
    const type = KEYWORDS[name];
    if (type === undefined) return fail(`the word "${shownName(text)}" is not a geometry keyword of WKT`);
    if (type === "GeometryCollection" && level >= MAX_COLLECTION_NESTING) {
      fail(`the GEOMETRYCOLLECTION geometries nest deeper than ${MAX_COLLECTION_NESTING} levels`, "unregistered");
    }
    next();
    if (size === 0 && kind === "word") {
      const word = text.toUpperCase();
      const tag = TAGS.find((entry) => entry[0] === word);
      if (tag !== undefined) {
        size = tag[1];
        next();
      }
    }
    if (size === 0) size = 2;
    else tagged += 1;
    counts.geometries[type] += 1;
    if (kind === "word" && text.toUpperCase() === "EMPTY") {
      next();
      return;
    }
    if (kind !== "(") need('"(" or EMPTY');
    if (type === "Point") {
      next();
      pointShape(size, shapes);
      close();
    } else if (type === "LineString") {
      lineShape(size, shapes);
    } else if (type === "Polygon") {
      polygonShape(size, shapes);
    } else if (type === "MultiPoint") {
      list(() => {
        const inside = kind === "(";
        if (inside) next();
        pointShape(size, shapes);
        if (inside) close();
      });
    } else if (type === "MultiLineString") {
      list(() => lineShape(size, shapes));
    } else if (type === "MultiPolygon") {
      list(() => polygonShape(size, shapes));
    } else {
      list(() => geometry(level + 1, shapes));
    }
  };

  /** Reads the prefix `SRID=4326;`. The current token is the word SRID. */
  const srid = (): void => {
    const form = "the SRID prefix must have the form SRID=4326;";
    next();
    if (kind !== "=") fail(form);
    next();
    if (!SRID.test(text)) fail(form);
    if (Number(text) !== 4326) fail(`the SRID ${text} is not supported; the engine reads the SRID 4326 only, and it does not change coordinates`, "E_UNSUPPORTED");
    next();
    if (kind !== ";") fail(form);
    next();
  };

  const features: GeoFeature[] = [];
  next();
  if (kind === "end") fail("the wkt source has no geometry");
  while (kind !== "end") {
    if (kind !== "word") need("a geometry keyword");
    if (features.length > 0 && tokenLine === lineBefore) fail("a geometry must start on a new line");
    if (features.length >= MAX_FEATURES) fail(`the source has more than ${MAX_FEATURES} geometries`, "unregistered");
    if (text.toUpperCase() === "SRID") srid();
    const shapes: GeoShape[] = [];
    geometry(0, shapes);
    features.push({ properties: null, shapes });
  }
  return finishMap(features, counts, tagged > 0 ? [`geometries with a Z, M or ZM tag: ${tagged}; the reader drops each extra ordinate`] : []);
}
