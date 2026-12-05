// The work of the check of the length unit of a STEP or IGES file. The tests count the bytes that the check reads and the
// bytes that it copies into a text (src/scan-work.ts), and they never measure time. A file that makes one record or
// one text very long must make the work grow in proportion to the size of the file. A limit on the count ends a scan
// that is too slow at once, so a quadratic scan fails an assertion and does not run into a time limit.
import { afterEach, describe, expect, test } from "bun:test";
import { RenderError } from "../../src/errors.ts";
import { checkFileUnit } from "../../src/mesh/file-unit.ts";
import { ScanLimitError, scanWork } from "../../src/scan-work.ts";

/** Most bytes that the check may read for each byte of the file. The measured most is 4. */
const MOST_READS_PER_BYTE = 8;

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

interface Work {
  /** The bytes that the check read, or infinity when it read more than the limit. */
  reads: number;
  /** The bytes that the check copied into a text. */
  copied: number;
}

afterEach(() => {
  scanWork.limit = Number.POSITIVE_INFINITY;
});

/** Runs the check on a file and gives its work. A unit that the reader does not convert is not an error of the scan. */
function workOf(format: "step" | "iges", bytes: Uint8Array, limit = MOST_READS_PER_BYTE * bytes.length): Work {
  scanWork.characters = 0;
  scanWork.copied = 0;
  scanWork.limit = limit;
  try {
    checkFileUnit(format, bytes);
  } catch (error) {
    if (error instanceof ScanLimitError) return { reads: Number.POSITIVE_INFINITY, copied: scanWork.copied };
    if (!(error instanceof RenderError) || error.code !== "E_UNSUPPORTED") throw error;
  } finally {
    scanWork.limit = Number.POSITIVE_INFINITY;
  }
  return { reads: scanWork.characters, copied: scanWork.copied };
}

const STEP_HEAD = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN'));\nENDSEC;\nDATA;\n";
const STEP_TAIL = "ENDSEC;\nEND-ISO-10303-21;\n";
const stepWith = (records: string): Uint8Array => encode(STEP_HEAD + records + STEP_TAIL);
const MILLIMETER = "#5=( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) );\n";
const PETA = "#5=( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.PETA.,.METRE.) );\n";
const CONTEXT = "#8=( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNIT_ASSIGNED_CONTEXT((#5)) REPRESENTATION_CONTEXT('','') );\n";

/** A STEP file of one hostile shape; the argument is the number of repeats. */
const STEP_SHAPES: ReadonlyArray<readonly [string, (repeats: number) => string, number, number]> = [
  // The old scan started a search at each `#=` of one long record, and each search read to the end of the record.
  ["one record of repeated `#1=` (a search at each one)", (k) => `#1=X(${"#1=".repeat(k)});\n`, 1300, 10400],
  ["one record of 1.5 million references `#1,`", (k) => `#1=X(${"#1,".repeat(k)});\n`, 190000, 1520000],
  ["one quoted string that holds `;`, `LENGTH_UNIT` and `#2=#3`", (k) => `#1=NAME('${"; LENGTH_UNIT #2=#3 ".repeat(k)}');\n`, 1000, 8000],
  ["one quoted string of doubled quotes", (k) => `#1=A('${"''".repeat(k)}');\n`, 4000, 32000],
  ["one record of comments that hold `;`, a quote and `LENGTH_UNIT`", (k) => `#1=A(${"/* ; ' LENGTH_UNIT */".repeat(k)});\n`, 1000, 8000],
  ["a string with no end that holds `;` and `LENGTH_UNIT`", (k) => `#1=A('${"x;LENGTH_UNIT".repeat(k)}\n`, 1000, 8000],
  ["many records of geometry", (k) => "#500=CARTESIAN_POINT('',(1.,2.,3.));\n".repeat(k), 1000, 8000],
  ["many `GLOBAL_UNIT_ASSIGNED_CONTEXT` in one record", (k) => `#1=${"GLOBAL_UNIT_ASSIGNED_CONTEXT((#2,#3,#4)) ".repeat(k)};\n`, 1000, 8000],
  ["one record of the word `_UNIT` repeated", (k) => `#1=A_UNIT(${"_UNIT ".repeat(k)});\n`, 1000, 8000],
  ["many records of units", (k) => MILLIMETER.repeat(k), 1000, 8000],
];

describe("the work of the check of a STEP file grows in proportion to the size of the file", () => {
  test.each(STEP_SHAPES)("%s", (_name, make, small, large) => {
    const little = stepWith(make(small));
    const big = stepWith(make(large));
    const readsLittle = workOf("step", little).reads;
    const readsBig = workOf("step", big).reads;
    // The count is at least one read for each byte, so a scan that goes round the count fails here.
    expect(readsLittle).toBeGreaterThanOrEqual(little.length);
    expect(readsBig).toBeGreaterThanOrEqual(big.length);
    expect(readsBig).toBeLessThanOrEqual(MOST_READS_PER_BYTE * big.length);
    // The size grows by a factor, and the reads must grow by about the same factor.
    expect(readsBig / readsLittle).toBeLessThan(1.5 * (big.length / little.length));
  });

  test.each(STEP_SHAPES)("%s: the check copies no more bytes than the file holds", (_name, make, _small, large) => {
    const big = stepWith(make(large));
    expect(workOf("step", big).copied).toBeLessThanOrEqual(big.length);
  });
});

describe("the check of a STEP file copies only the records that name a unit", () => {
  const FILLER = "#500=CARTESIAN_POINT('',(1.,2.,3.));\n#501=VERTEX_POINT('',#500);\n#502=EDGE_CURVE('',#501,#501,#500,.T.);\n";

  test("a model of 3.7 MB with one unit and one context copies the two records", () => {
    const bytes = stepWith(MILLIMETER + CONTEXT + FILLER.repeat(30000));
    expect(bytes.length).toBeGreaterThan(3_000_000);
    const { copied } = workOf("step", bytes);
    expect(copied).toBeGreaterThan(0);
    expect(copied).toBeLessThan(512);
  });

  test("a quoted string of 1 MB in a record that names a unit is never copied", () => {
    const bytes = stepWith(`#1=NAME_UNIT('${"x".repeat(1_000_000)}');\n`);
    expect(workOf("step", bytes).copied).toBeLessThan(64);
  });

  test("a record that names a unit is read at least three times: its end, its plain text and its words", () => {
    const bytes = stepWith(`#1=A_UNIT(${"_UNIT ".repeat(8000)});\n`);
    expect(workOf("step", bytes).reads).toBeGreaterThan(3.5 * 6 * 8000);
  });

  test("a model with no unit word copies nothing", () => {
    expect(workOf("step", stepWith(FILLER.repeat(1000))).copied).toBe(0);
  });
});

describe("a unit word in a string or in a comment is not read as a unit", () => {
  const NOT_UNITS: ReadonlyArray<readonly [string, string]> = [
    ["a string that holds a semicolon", "#5=DESCRIPTION('the LENGTH_UNIT of the part ; is the metre');\n"],
    ["a string with a doubled quote", "#5=DESCRIPTION('it''s the LENGTH_UNIT; of the part');\n"],
    ["a comment", "#5=DESCRIPTION('part') /* the LENGTH_UNIT of the part */;\n"],
    ["a comment that holds a semicolon and a quote", "#5=DESCRIPTION('part') /* the ' ; LENGTH_UNIT of the part */;\n"],
  ];

  test.each(NOT_UNITS)("%s that is named by a unit context: the context is left to the reader", (_name, record) => {
    expect(() => checkFileUnit("step", stepWith(record + CONTEXT))).not.toThrow();
  });

  test.each(NOT_UNITS)("%s: the real unit after it is still read", (_name, record) => {
    const error = (() => {
      try {
        checkFileUnit("step", stepWith(`${record}${PETA.replace("#5=", "#6=")}${CONTEXT.replace("#5", "#6")}`));
      } catch (caught) {
        return caught as RenderError;
      }
      return undefined;
    })();
    expect(error?.code).toBe("E_UNSUPPORTED");
    expect(error?.message).toContain("PETA");
  });

  test("a unit that the reader does not convert is read when a string before it holds a semicolon", () => {
    expect(() => checkFileUnit("step", stepWith(`#4=NOTE('a;b');\n${PETA}${CONTEXT}`))).toThrow(/PETA/);
  });

  test("a unit that the reader converts passes with the same text", () => {
    expect(() => checkFileUnit("step", stepWith(`#4=NOTE('a;b');\n${MILLIMETER}${CONTEXT}`))).not.toThrow();
  });

  test("a comment before the entity does not hide it", () => {
    expect(() => checkFileUnit("step", stepWith(`/* a ; remark */ ${PETA}${CONTEXT}`))).toThrow(/PETA/);
  });

  test("a record with no hash and number is not an entity", () => {
    // A context that names `#0` would find the entity if the check gave the number 0 to a record with no number.
    expect(() => checkFileUnit("step", stepWith(`#=( LENGTH_UNIT() SI_UNIT(.PETA.,.METRE.) );\n${CONTEXT.replace("#5", "#0")}`))).not.toThrow();
  });

  test("the message of an unsupported unit shows each string of the entity as an empty string", () => {
    const record = "#5=( LENGTH_UNIT() NAMED_UNIT(*) WEIRD_UNIT('a name; with LENGTH_UNIT') );\n";
    expect(() => checkFileUnit("step", stepWith(record + CONTEXT))).toThrow(/WEIRD_UNIT\(''\)/);
  });

  test("a record with a hash and a number but no equals sign is not an entity", () => {
    expect(() => checkFileUnit("step", stepWith(`#5( LENGTH_UNIT() SI_UNIT(.PETA.,.METRE.) );\n${CONTEXT}`))).not.toThrow();
  });
});

/** An IGES file: a start line, the global section as lines of 72 columns, and some data lines. */
function igesFile(global: string, dataLines: number): string {
  const line = (text: string, section: string, number: number): string => `${text.padEnd(72)}${section}${String(number).padStart(7)}\n`;
  const lines = [line("start", "S", 1)];
  for (let at = 0, n = 1; at < global.length; at += 72, n += 1) lines.push(line(global.slice(at, at + 72), "G", n));
  for (let n = 1; n <= dataLines; n += 1) lines.push(line("     110       1       0       0       0       0       0       000000000", "D", n));
  return lines.join("");
}

/** The global text with the default delimiters, 11 parameters of no meaning, then the units flag 2. */
const igesGlobal = (extra: string): string => `,,${"x,".repeat(11)}2,${extra};`;

describe("the work of the check of an IGES file grows in proportion to the global section", () => {
  const SHAPES: ReadonlyArray<readonly [string, (repeats: number) => string, number, number]> = [
    ["many parameters", (k) => igesGlobal("x,".repeat(k)), 1000, 8000],
    ["one parameter of digits that is no Hollerith string", (k) => igesGlobal("1".repeat(k)), 1000, 8000],
    ["a Hollerith string of a very large length", (k) => igesGlobal(`99999999H${"x".repeat(k)}`), 1000, 8000],
    ["many Hollerith strings that hold a delimiter", (k) => igesGlobal("2H,;,".repeat(k)), 1000, 8000],
  ];

  test.each(SHAPES)("%s", (_name, make, small, large) => {
    const globalLittle = make(small);
    const globalBig = make(large);
    const little = encode(igesFile(globalLittle, 0));
    const big = encode(igesFile(globalBig, 0));
    const readsLittle = workOf("iges", little).reads;
    const readsBig = workOf("iges", big).reads;
    // The scan reads each line once, and the parse of the section reads at least a quarter of its text again.
    expect(readsLittle).toBeGreaterThanOrEqual(little.length + globalLittle.length / 4);
    expect(readsBig).toBeGreaterThanOrEqual(big.length + globalBig.length / 4);
    expect(readsBig).toBeLessThanOrEqual(MOST_READS_PER_BYTE * big.length);
    expect(readsBig / readsLittle).toBeLessThan(1.5 * (big.length / little.length));
  });

  test("the check reads no line after the global section", () => {
    const global = igesGlobal("");
    const none = workOf("iges", encode(igesFile(global, 0))).reads;
    const many = workOf("iges", encode(igesFile(global, 5000))).reads;
    // The data lines come after the section, so 5000 more of them add no read apart from the one line that ends the section.
    expect(many - none).toBeLessThanOrEqual(81);
    expect(many).toBeLessThan(2000);
  });

  test("the check copies only the 72 columns of each line of the global section", () => {
    const global = igesGlobal("x,".repeat(500));
    const bytes = encode(igesFile(global, 3000));
    const lines = Math.ceil(global.length / 72);
    expect(workOf("iges", bytes).copied).toBe(72 * lines);
  });
});
