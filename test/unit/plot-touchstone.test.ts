import { describe, expect, test } from "bun:test";
import {
  MAX_TOUCHSTONE_LINE_CHARS,
  MAX_TOUCHSTONE_RECORDS,
  magnitudeOf,
  readTouchstone,
  toDb,
  toPhase,
  toVswr,
  touchstoneToFigure,
  type TouchstoneOptions,
} from "../../src/plot/touchstone.ts";

interface Caught {
  code?: string;
  line?: number;
  message?: string;
}

function rejection(run: () => unknown): Caught {
  try {
    run();
  } catch (error) {
    const e = error as Caught;
    return { code: e.code, line: e.line, message: e.message };
  }
  return {};
}

const figure = (text: string, options: TouchstoneOptions = {}) => touchstoneToFigure(text, options);
const traceOf = (text: string, options: TouchstoneOptions, name: string) => {
  const trace = figure(text, options).figure.data.find((t) => t.name === name);
  if (trace === undefined) throw new Error(`no trace ${name}`);
  return trace as { name: string; x: number[]; y: number[]; mode: string; type: string };
};

// The constants of this block come from a hand calculation, not from the code under test.
// 20*log10(0.5) = -20*log10(2) = -6.020599913279624. 20*log10(2) = 6.020599913279624. 10*log10(2) = 3.010299956639812.
// atan(4/3) = 53.13010235415598 degrees. 10^(-20/20) = 0.1. 10^(6/20) = 1.9952623149688795.
const DB_OF_HALF = -6.020599913279624;
const DB_OF_TWO = 6.020599913279624;
const ANGLE_3_4 = 53.13010235415598;

describe("the conversions of one pair of numbers", () => {
  test("the magnitude of each format", () => {
    expect(magnitudeOf("MA", 0.5, 45)).toBe(0.5);
    expect(magnitudeOf("DB", -20, 90)).toBeCloseTo(0.1, 15);
    expect(magnitudeOf("DB", 6, 0)).toBeCloseTo(1.9952623149688795, 12);
    expect(magnitudeOf("DB", 0, 0)).toBe(1);
    expect(magnitudeOf("RI", 3, 4)).toBe(5);
    expect(magnitudeOf("RI", -3, -4)).toBe(5);
    expect(magnitudeOf("RI", 0, -2)).toBe(2);
  });

  test("the view db: 20 times the base-10 logarithm of the magnitude", () => {
    expect(toDb("MA", 0.5, 45)).toBeCloseTo(DB_OF_HALF, 12);
    expect(toDb("MA", 2, -10)).toBeCloseTo(DB_OF_TWO, 12);
    expect(toDb("MA", 1, 0)).toBe(0);
    expect(toDb("MA", 10, 0)).toBeCloseTo(20, 12);
    expect(toDb("MA", 0.01, 0)).toBeCloseTo(-40, 12);
    expect(toDb("RI", 0.3, 0.4)).toBeCloseTo(DB_OF_HALF, 12);
    expect(toDb("RI", 1, 1)).toBeCloseTo(3.010299956639812, 12);
    expect(toDb("RI", 0, -1)).toBe(0);
  });

  test("the view db gives the first number of a DB pair with no change", () => {
    expect(toDb("DB", -20, 90)).toBe(-20);
    expect(toDb("DB", -3.0103, 5)).toBe(-3.0103);
    expect(toDb("DB", 7.25, 5)).toBe(7.25);
  });

  test("a magnitude of 0 has no value in dB", () => {
    expect(toDb("MA", 0, 30)).toBeUndefined();
    expect(toDb("RI", 0, 0)).toBeUndefined();
    expect(toDb("MA", -0, 30)).toBeUndefined();
  });

  test("a magnitude that is not finite has no value in dB", () => {
    expect(toDb("RI", 1.7e308, 1.7e308)).toBeUndefined();
  });

  test("the view phase: the second number for MA and DB, and the angle of the point for RI", () => {
    expect(toPhase("MA", 0.5, 45)).toBe(45);
    expect(toPhase("DB", -20, -170.5)).toBe(-170.5);
    expect(toPhase("MA", 0.5, 270)).toBe(270);
    expect(toPhase("RI", 0.3, 0.4)).toBeCloseTo(ANGLE_3_4, 12);
    expect(toPhase("RI", 1, 1)).toBeCloseTo(45, 12);
    expect(toPhase("RI", 0, 1)).toBeCloseTo(90, 12);
    expect(toPhase("RI", 0, -1)).toBeCloseTo(-90, 12);
    expect(toPhase("RI", -1, 0)).toBeCloseTo(180, 12);
    expect(toPhase("RI", -1, -1)).toBeCloseTo(-135, 12);
    expect(toPhase("RI", 2, 0)).toBe(0);
  });

  test("the view vswr: (1 + m) / (1 - m)", () => {
    expect(toVswr("MA", 0.5, 45)).toBe(3);
    expect(toVswr("MA", 0, 0)).toBe(1);
    expect(toVswr("MA", 0.2, 0)).toBeCloseTo(1.5, 12);
    expect(toVswr("MA", 0.25, 0)).toBeCloseTo(5 / 3, 12);
    expect(toVswr("DB", -20, 90)).toBeCloseTo(11 / 9, 12);
    expect(toVswr("DB", DB_OF_HALF, 0)).toBeCloseTo(3, 10);
    expect(toVswr("RI", 0.3, 0.4)).toBeCloseTo(3, 12);
    expect(toVswr("RI", 0, -0.2)).toBeCloseTo(1.5, 12);
  });

  test("a magnitude of 1 or more has no VSWR", () => {
    expect(toVswr("MA", 1, 0)).toBeUndefined();
    expect(toVswr("MA", 1.5, 0)).toBeUndefined();
    expect(toVswr("DB", 0, 0)).toBeUndefined();
    expect(toVswr("RI", 0.6, 0.8)).toBeUndefined();
    expect(toVswr("RI", 3, 4)).toBeUndefined();
  });
});

describe("the option line", () => {
  test("the defaults are GHz, S, MA and 50", () => {
    const data = readTouchstone("#\n1 0.5 10\n");
    expect({ unit: data.unit, parameter: data.parameter, format: data.format, resistance: data.resistance }).toEqual({ unit: "GHz", parameter: "S", format: "MA", resistance: 50 });
  });

  test("each token is read, in any order and in any case", () => {
    const data = readTouchstone("# r 75 ri y khz\n1 0.5 10\n");
    expect({ unit: data.unit, parameter: data.parameter, format: data.format, resistance: data.resistance }).toEqual({ unit: "kHz", parameter: "Y", format: "RI", resistance: 75 });
    expect(readTouchstone("# HZ Z DB R 1e2\n1 0.5 10\n")).toMatchObject({ unit: "Hz", parameter: "Z", format: "DB", resistance: 100 });
    expect(readTouchstone("# MhZ s Ma\n1 0.5 10\n")).toMatchObject({ unit: "MHz", parameter: "S", format: "MA", resistance: 50 });
    expect(readTouchstone("# gHz\n1 0.5 10\n").unit).toBe("GHz");
  });

  test("the first token can touch the number sign, and tabs divide tokens", () => {
    expect(readTouchstone("#MHz\tRI\n1 0.5 10\n")).toMatchObject({ unit: "MHz", format: "RI" });
  });

  test("blanks before the number sign are permitted", () => {
    expect(readTouchstone("  \t# MHz\n1 0.5 10\n").unit).toBe("MHz");
  });

  test("a comment ends the option line", () => {
    expect(readTouchstone("# MHz ! RI R 75\n1 0.5 10\n")).toMatchObject({ unit: "MHz", format: "MA", resistance: 50 });
  });

  test("an unknown token rejects with its line", () => {
    const got = rejection(() => readTouchstone("! c\n# GHz S MA R 50 Q\n1 0.5 10\n"));
    expect(got).toEqual({ code: "E_INPUT", line: 2, message: 'line 2: the option line has the unknown token "Q"' });
  });

  test("a second token of one kind rejects", () => {
    expect(rejection(() => readTouchstone("# GHz MHz\n1 0.5 10\n"))).toEqual({ code: "E_INPUT", line: 1, message: "line 1: the option line gives the frequency unit two times" });
    expect(rejection(() => readTouchstone("# S Y\n1 0.5 10\n")).message).toBe("line 1: the option line gives the parameter kind two times");
    expect(rejection(() => readTouchstone("# MA ri\n1 0.5 10\n")).message).toBe("line 1: the option line gives the number format two times");
    expect(rejection(() => readTouchstone("# R 50 R 75\n1 0.5 10\n")).message).toBe("line 1: the option line gives the reference resistance two times");
  });

  test("the resistance must be a number greater than 0", () => {
    const message = "line 1: the option line needs a number greater than 0 after R";
    expect(rejection(() => readTouchstone("# GHz R\n1 0.5 10\n"))).toEqual({ code: "E_INPUT", line: 1, message });
    expect(rejection(() => readTouchstone("# R MA\n1 0.5 10\n")).message).toBe(message);
    expect(rejection(() => readTouchstone("# R 0\n1 0.5 10\n")).message).toBe(message);
    expect(rejection(() => readTouchstone("# R -50\n1 0.5 10\n")).message).toBe(message);
    expect(readTouchstone("# R 0.5\n1 0.5 10\n").resistance).toBe(0.5);
  });

  test("the kinds G and H reject with E_UNSUPPORTED", () => {
    expect(rejection(() => readTouchstone("# GHz H\n1 0.5 10\n"))).toEqual({ code: "E_UNSUPPORTED", line: 1, message: "line 1: the parameter kind H is not supported; the kinds are S, Y and Z" });
    expect(rejection(() => readTouchstone("# g\n1 0.5 10\n")).message).toBe("line 1: the parameter kind G is not supported; the kinds are S, Y and Z");
  });

  test("a data line before the option line rejects", () => {
    expect(rejection(() => readTouchstone("! c\n\n1 0.5 10\n# GHz\n"))).toEqual({ code: "E_INPUT", line: 3, message: "line 3: a data line comes before the option line; the option line starts with #" });
  });

  test("a second option line is ignored with a warning", () => {
    const data = readTouchstone("# MHz RI\n1 0.5 10\n# GHz MA R 75 bad\n2 0.5 10\n");
    expect(data).toMatchObject({ unit: "MHz", format: "RI", resistance: 50 });
    expect(data.frequencies).toEqual([1, 2]);
    expect(data.warnings).toEqual(["line 3: the reader ignores a second option line"]);
  });

  test("a keyword of version 2 rejects with E_UNSUPPORTED", () => {
    expect(rejection(() => readTouchstone("! c\n[Version] 2.0\n# GHz\n"))).toEqual({ code: "E_UNSUPPORTED", line: 2, message: "line 2: a keyword in brackets is a part of Touchstone version 2; the reader reads version 1 only" });
    expect(rejection(() => readTouchstone("# GHz\n 1 0.5 10\n\t[End]\n")).line).toBe(3);
  });
});

describe("the lines of the source", () => {
  test("a line ends at CRLF, LF or CR, and the last line needs no end", () => {
    const data = readTouchstone("# GHz\r\n1 0.5 10\r2 0.4 20\n3 0.3 30");
    expect(data.frequencies).toEqual([1, 2, 3]);
    expect(data.lines).toEqual([2, 3, 4]);
  });

  test("CRLF is one line end", () => {
    expect(rejection(() => readTouchstone("# GHz\r\n1 0.5 10\r\n2 x 10\r\n")).line).toBe(3);
  });

  test("a byte order mark at the start is dropped", () => {
    expect(readTouchstone("\ufeff# MHz\n1 0.5 10\n").unit).toBe("MHz");
    expect(rejection(() => readTouchstone("# MHz\n\ufeff1 0.5 10\n")).code).toBe("E_INPUT");
  });

  test("a comment and an empty line are ignored, and a comment can follow data", () => {
    const data = readTouchstone("! a\n\n   \n# GHz ! unit\n!b\n1 0.5 10 ! first\n\t\n2 0.4 20!second 3 4\n");
    expect(data.frequencies).toEqual([1, 2]);
    expect(data.lines).toEqual([6, 8]);
    expect(data.a[0]).toEqual([0.5, 0.4]);
    expect(data.b[0]).toEqual([10, 20]);
  });

  test("the first exclamation mark of a line starts the comment", () => {
    expect(readTouchstone("# GHz ! a ! Q\n1 0.5 10 ! a ! 7 8\n").b[0]).toEqual([10]);
  });

  test("blanks and tabs divide the numbers, at each count", () => {
    expect(readTouchstone("# GHz\n \t 1 \t\t 0.5    10 \t\n").a[0]).toEqual([0.5]);
  });

  test("each number form of the table reader is a number", () => {
    const data = readTouchstone("# GHz RI\n+1 -0.5 1.5e-3\n2. .5 1E2\n");
    expect(data.frequencies).toEqual([1, 2]);
    expect(data.a[0]).toEqual([-0.5, 0.5]);
    expect(data.b[0]).toEqual([0.0015, 100]);
  });

  test("a token that is not a number rejects with its line and the token", () => {
    expect(rejection(() => readTouchstone("# GHz\n1 0.5 10\n2 abc 10\n"))).toEqual({ code: "E_INPUT", line: 3, message: 'line 3: "abc" is not a number' });
    expect(rejection(() => readTouchstone("# GHz\n1 =1+1 10\n")).message).toBe('line 2: "=1+1" is not a number');
    expect(rejection(() => readTouchstone("# GHz\n1 0x10 10\n")).code).toBe("E_INPUT");
    expect(rejection(() => readTouchstone("# GHz\n1 Infinity 10\n")).code).toBe("E_INPUT");
    expect(rejection(() => readTouchstone("# GHz\n1 1e999 10\n")).code).toBe("E_INPUT");
    expect(rejection(() => readTouchstone("# GHz\n1,0.5,10\n")).code).toBe("E_INPUT");
  });

  test("a long bad token is cut in the message", () => {
    const got = rejection(() => readTouchstone(`# GHz\n1 ${"x".repeat(50)} 10\n`));
    expect(got.message).toBe(`line 2: "${"x".repeat(40)}..." is not a number`);
    expect(rejection(() => readTouchstone(`# GHz\n1 ${"x".repeat(40)} 10\n`)).message).toBe(`line 2: "${"x".repeat(40)}" is not a number`);
  });

  test("a line over the limit rejects with E_LIMIT before the reader reads its tokens", () => {
    const ok = `# GHz\n1 0.5 10${" ".repeat(MAX_TOUCHSTONE_LINE_CHARS - 8)}\n`;
    expect(readTouchstone(ok).frequencies).toEqual([1]);
    const long = `# GHz\n1 0.5 10${" ".repeat(MAX_TOUCHSTONE_LINE_CHARS - 7)}\n`;
    expect(rejection(() => readTouchstone(long))).toEqual({ code: "E_LIMIT", line: 2, message: `line 2 has more than ${MAX_TOUCHSTONE_LINE_CHARS} characters` });
    const comment = `# GHz\n1 0.5 10 !${"c".repeat(MAX_TOUCHSTONE_LINE_CHARS)}\n`;
    expect(rejection(() => readTouchstone(comment)).code).toBe("E_LIMIT");
    const last = `# GHz\n1 abc 10${" ".repeat(MAX_TOUCHSTONE_LINE_CHARS)}`;
    expect(rejection(() => readTouchstone(last)).code).toBe("E_LIMIT");
  });

  test("the limits are the values of the design", () => {
    expect(MAX_TOUCHSTONE_LINE_CHARS).toBe(4096);
    expect(MAX_TOUCHSTONE_RECORDS).toBe(100000);
  });

  test("a file with more records than the limit rejects with E_LIMIT", () => {
    const rows: string[] = ["# Hz"];
    for (let k = 1; k <= MAX_TOUCHSTONE_RECORDS; k += 1) rows.push(`${k} 0.5 10`);
    expect(readTouchstone(rows.join("\n")).frequencies.length).toBe(MAX_TOUCHSTONE_RECORDS);
    rows.push(`${MAX_TOUCHSTONE_RECORDS + 1} 0.5 10`);
    expect(rejection(() => readTouchstone(rows.join("\n")))).toEqual({
      code: "E_LIMIT",
      line: MAX_TOUCHSTONE_RECORDS + 2,
      message: `the file has more than ${MAX_TOUCHSTONE_RECORDS} data records (line ${MAX_TOUCHSTONE_RECORDS + 2})`,
    });
  });

  test("a file with no data record rejects", () => {
    expect(rejection(() => readTouchstone("! c\n# GHz\n"))).toEqual({ code: "E_INPUT", line: undefined, message: "the file has no data record" });
    expect(rejection(() => readTouchstone("")).message).toBe("the file has no data record");
  });
});

const TWO = "# GHz S RI\n1 11 -11 21 -21 12 -12 22 -22\n2 0.11 -0.11 0.21 -0.21 0.12 -0.12 0.22 -0.22\n";
const THREE = "# GHz S RI\n1 11 -11 12 -12 13 -13\n 21 -21 22 -22 23 -23\n 31 -31 32 -32 33 -33\n";
const FOUR = [
  "# GHz S RI",
  "5 11 -11 12 -12 13 -13 14 -14",
  "  21 -21 22 -22 23 -23 24 -24",
  "  31 -31 32 -32 33 -33 34 -34",
  "  41 -41 42 -42 43 -43 44 -44",
  "",
].join("\n");

describe("the port count and the order of the parameters", () => {
  test("3 numbers on the first data line give one port", () => {
    const data = readTouchstone("# GHz\n1 0.5 10\n");
    expect(data.ports).toBe(1);
    expect(data.a).toEqual([[0.5]]);
    expect(data.b).toEqual([[10]]);
  });

  test("9 numbers give two ports, and the file order is S11, S21, S12, S22", () => {
    const data = readTouchstone(TWO);
    expect(data.ports).toBe(2);
    // The index of a parameter is (row - 1) * ports + (column - 1): S11, S12, S21, S22.
    expect(data.a).toEqual([[11, 0.11], [12, 0.12], [21, 0.21], [22, 0.22]]);
    expect(data.b).toEqual([[-11, -0.11], [-12, -0.12], [-21, -0.21], [-22, -0.22]]);
  });

  test("one data line of 9 numbers is a file of two ports", () => {
    expect(readTouchstone("# GHz S RI\n1 11 -11 21 -21 12 -12 22 -22").ports).toBe(2);
  });

  test("7 numbers give three ports, in the row order with continuation lines", () => {
    const data = readTouchstone(THREE);
    expect(data.ports).toBe(3);
    expect(data.frequencies).toEqual([1]);
    expect(data.lines).toEqual([2]);
    expect(data.a.map((values) => values[0])).toEqual([11, 12, 13, 21, 22, 23, 31, 32, 33]);
    expect(data.b.map((values) => values[0])).toEqual([-11, -12, -13, -21, -22, -23, -31, -32, -33]);
  });

  test("9 numbers and then 8 numbers give four ports, in the row order", () => {
    const data = readTouchstone(FOUR);
    expect(data.ports).toBe(4);
    expect(data.frequencies).toEqual([5]);
    expect(data.a.map((values) => values[0])).toEqual([11, 12, 13, 14, 21, 22, 23, 24, 31, 32, 33, 34, 41, 42, 43, 44]);
    expect(data.b[15]).toEqual([-44]);
  });

  test("two records of four ports keep their lines", () => {
    const data = readTouchstone(FOUR + FOUR.split("\n").slice(1).join("\n").replace("5 11", "6 11"));
    expect(data.frequencies).toEqual([5, 6]);
    expect(data.lines).toEqual([2, 6]);
    expect(data.a[4]).toEqual([21, 21]);
  });

  test("another count on the first data line rejects", () => {
    for (const count of [1, 2, 4, 5, 6, 8, 10, 33]) {
      const got = rejection(() => readTouchstone(`# GHz\n${Array.from({ length: count }, (_u, k) => k + 1).join(" ")}\n`));
      expect(got).toEqual({ code: "E_INPUT", line: 2, message: `line 2 has ${count} number(s); the first data line has 3, 7 or 9 numbers, or the option ports gives the count` });
    }
  });

  test("the option ports gives the count", () => {
    expect(readTouchstone(TWO, 2).ports).toBe(2);
    expect(readTouchstone(FOUR, 4).a[15]).toEqual([44]);
    // A record of three ports on one line needs the option.
    const oneLine = "# GHz S RI\n1 11 -11 12 -12 13 -13 21 -21 22 -22 23 -23 31 -31 32 -32 33 -33\n";
    expect(readTouchstone(oneLine, 3).a.map((values) => values[0])).toEqual([11, 12, 13, 21, 22, 23, 31, 32, 33]);
    expect(rejection(() => readTouchstone(oneLine)).code).toBe("E_INPUT");
  });

  test("the option ports must be an integer from 1 to 4", () => {
    for (const bad of [0, 5, 1.5, -1, Number.NaN, "2" as unknown as number]) {
      expect(rejection(() => readTouchstone(TWO, bad))).toEqual({ code: "E_INPUT", line: undefined, message: "option ports must be an integer from 1 to 4" });
    }
  });

  test("a line with a wrong count rejects with its line, for one port and for two ports", () => {
    expect(rejection(() => readTouchstone("# GHz\n1 0.5 10\n2 0.5\n"))).toEqual({ code: "E_INPUT", line: 3, message: "line 3 has 2 number(s); a record of a file with 1 port(s) has 3" });
    expect(rejection(() => readTouchstone("# GHz\n1 0.5 10\n2 0.5 10 3\n")).line).toBe(3);
    expect(rejection(() => readTouchstone(`${TWO}3 1 2 3 4 5 6 7\n`))).toEqual({ code: "E_INPUT", line: 4, message: "line 4 has 8 number(s); a record of a file with 2 port(s) has 9" });
    expect(rejection(() => readTouchstone(TWO, 1)).line).toBe(2);
    expect(rejection(() => readTouchstone(FOUR, 2)).line).toBe(3);
  });

  test("noise data of a file of two ports rejects with E_UNSUPPORTED", () => {
    expect(rejection(() => readTouchstone(`${TWO}1 0.7 0.4 20 0.3\n`))).toEqual({ code: "E_UNSUPPORTED", line: 4, message: "line 4: a line of 5 numbers is noise data; the reader does not read noise data" });
    // Five numbers on the first data line are not noise data.
    expect(rejection(() => readTouchstone("# GHz\n1 0.7 0.4 20 0.3\n", 2)).code).toBe("E_INPUT");
    // A file of one port has no noise data.
    expect(rejection(() => readTouchstone("# GHz\n1 0.5 10\n1 0.7 0.4 20 0.3\n")).code).toBe("E_INPUT");
  });

  test("a line with more numbers than the record needs rejects with its line", () => {
    const got = rejection(() => readTouchstone("# GHz S RI\n1 11 -11 12 -12 13 -13\n 21 -21 22 -22 23 -23\n 31 -31 32 -32 33 -33 9\n"));
    expect(got).toEqual({ code: "E_INPUT", line: 4, message: "line 4 has more numbers than the record that starts on line 2 needs; a record of 3 ports has 19" });
  });

  test("a file that ends in a record rejects with the line of the record", () => {
    const got = rejection(() => readTouchstone(`${THREE}2 11 -11 12 -12 13 -13\n 21 -21\n`));
    expect(got).toEqual({ code: "E_INPUT", line: 5, message: "line 5: the file ends in the record that starts on this line; the record has 9 of 19 numbers" });
  });

  test("a record that is full ends at its line, and the next line starts a record", () => {
    const data = readTouchstone(`${THREE}2 1 2 3 4 5 6\n 7 8 9 10 11 12\n 13 14 15 16 17 18\n`);
    expect(data.frequencies).toEqual([1, 2]);
    expect(data.lines).toEqual([2, 5]);
    expect(data.a[8]).toEqual([33, 17]);
  });
});

describe("the values of a record", () => {
  test("a frequency must be 0 or more", () => {
    expect(readTouchstone("# GHz\n0 0.5 10\n").frequencies).toEqual([0]);
    expect(rejection(() => readTouchstone("# GHz\n-1 0.5 10\n"))).toEqual({ code: "E_INPUT", line: 2, message: "line 2: the frequency -1 is less than 0" });
  });

  test("a frequency must be larger than the frequency before it", () => {
    expect(rejection(() => readTouchstone("# GHz\n1 0.5 10\n3 0.5 10\n2 0.5 10\n"))).toEqual({ code: "E_INPUT", line: 4, message: "line 4: the frequency 2 is not larger than the frequency 3 before it" });
    expect(rejection(() => readTouchstone("# GHz\n1 0.5 10\n1 0.5 10\n")).line).toBe(3);
  });

  test("a magnitude of the format MA must be 0 or more", () => {
    expect(rejection(() => readTouchstone("# GHz\n1 0.5 10\n2 -0.5 10\n"))).toEqual({ code: "E_INPUT", line: 3, message: "line 3: the magnitude -0.5 is less than 0" });
    expect(readTouchstone("# GHz\n1 0 10\n").a[0]).toEqual([0]);
    expect(readTouchstone("# GHz DB\n1 -0.5 10\n").a[0]).toEqual([-0.5]);
    expect(readTouchstone("# GHz RI\n1 -0.5 10\n").a[0]).toEqual([-0.5]);
    expect(readTouchstone("# GHz MA\n1 0.5 -10\n").b[0]).toEqual([-10]);
  });
});

const ONE_MA = "# MHz S MA R 50\n100 0.5 45\n200 0.2 -30\n300 0.25 170\n";

describe("the figure of a file", () => {
  test("the default view is db, with one trace of lines for each parameter and the axis titles", () => {
    const { figure: fig, warnings } = figure(ONE_MA);
    expect(warnings).toEqual([]);
    expect(fig.layout).toEqual({ xaxis: { title: { text: "Frequency (MHz)" } }, yaxis: { title: { text: "Magnitude (dB)" } } });
    expect(fig.data.length).toBe(1);
    const trace = fig.data[0] as { type: string; mode: string; name: string; x: number[]; y: number[] };
    expect({ type: trace.type, mode: trace.mode, name: trace.name, x: trace.x }).toEqual({ type: "scatter", mode: "lines", name: "S11", x: [100, 200, 300] });
    expect(trace.y[0]).toBeCloseTo(DB_OF_HALF, 12);
    expect(trace.y[1]).toBeCloseTo(-13.979400086720377, 10);
    expect(trace.y[2]).toBeCloseTo(-12.041199826559248, 10);
  });

  test("the view phase and the view vswr have their axis titles and values", () => {
    const phase = figure(ONE_MA, { view: "phase" }).figure;
    expect(phase.layout.yaxis).toEqual({ title: { text: "Phase (degrees)" } });
    expect((phase.data[0] as { y: number[] }).y).toEqual([45, -30, 170]);
    const vswr = figure(ONE_MA, { view: "vswr" }).figure;
    expect(vswr.layout.yaxis).toEqual({ title: { text: "VSWR" } });
    const y = (vswr.data[0] as { y: number[] }).y;
    expect(y[0]).toBe(3);
    expect(y[1]).toBeCloseTo(1.5, 12);
    expect(y[2]).toBeCloseTo(5 / 3, 12);
  });

  test("the unit of the axis is the unit of the file, and the title is the option", () => {
    expect(figure("# khz\n1 0.5 10\n").figure.layout.xaxis).toEqual({ title: { text: "Frequency (kHz)" } });
    expect(figure("#\n1 0.5 10\n").figure.layout.xaxis).toEqual({ title: { text: "Frequency (GHz)" } });
    expect(figure(ONE_MA, { title: "A <b>" }).figure.layout.title).toEqual({ text: "A <b>" });
    expect(figure(ONE_MA).figure.layout.title).toBeUndefined();
  });

  test("without params, db and phase draw each parameter in the row order", () => {
    expect(figure(TWO).figure.data.map((t) => t.name)).toEqual(["S11", "S12", "S21", "S22"]);
    expect(figure(THREE, { view: "phase" }).figure.data.map((t) => t.name)).toEqual(["S11", "S12", "S13", "S21", "S22", "S23", "S31", "S32", "S33"]);
    expect(figure(FOUR).figure.data.length).toBe(16);
  });

  test("the trace of S21 of a file of two ports holds the second pair of the line", () => {
    // RI (0.6, 0.8) has the magnitude 1 and the angle 53.13 degrees. RI (0, 0.1) has -20 dB and 90 degrees.
    const text = "# GHz S RI\n1 0 0.1 0.6 0.8 0 -10 1 0\n";
    expect(traceOf(text, {}, "S21").y[0]).toBeCloseTo(0, 12);
    expect(traceOf(text, {}, "S11").y[0]).toBeCloseTo(-20, 12);
    expect(traceOf(text, {}, "S12").y[0]).toBeCloseTo(20, 12);
    expect(traceOf(text, { view: "phase" }, "S21").y[0]).toBeCloseTo(ANGLE_3_4, 12);
    expect(traceOf(text, { view: "phase" }, "S12").y[0]).toBeCloseTo(-90, 12);
  });

  test("the trace of a file of three ports uses the row order", () => {
    // S23 is the sixth pair: (23, -23). Its angle is -45 degrees and its magnitude is 23 * sqrt(2).
    expect(traceOf(THREE, { view: "phase" }, "S23").y[0]).toBeCloseTo(-45, 12);
    expect(traceOf(THREE, {}, "S23").y[0]).toBeCloseTo(20 * Math.log10(23) + 3.010299956639812, 10);
    expect(traceOf(THREE, {}, "S32").y[0]).toBeCloseTo(20 * Math.log10(32) + 3.010299956639812, 10);
  });

  test("the kind of the file is the letter of each trace name", () => {
    expect(figure("# GHz Y RI\n1 1 1\n").figure.data.map((t) => t.name)).toEqual(["Y11"]);
    expect(figure("# GHz z RI\n1 1 1\n").figure.data.map((t) => t.name)).toEqual(["Z11"]);
  });

  test("params selects the parameters in its order, with any case and with blanks", () => {
    expect(figure(TWO, { params: "S21,S11" }).figure.data.map((t) => t.name)).toEqual(["S21", "S11"]);
    expect(figure(TWO, { params: " s22 ,\ts12" }).figure.data.map((t) => t.name)).toEqual(["S22", "S12"]);
    expect(figure(FOUR, { params: "S41" }).figure.data.map((t) => t.name)).toEqual(["S41"]);
    expect(traceOf(FOUR, { params: "S41", view: "phase" }, "S41").y[0]).toBeCloseTo(-45, 12);
    expect(figure("# GHz Y RI\n1 1 1\n", { params: "y11" }).figure.data.map((t) => t.name)).toEqual(["Y11"]);
  });

  test("a name of params with a wrong form rejects", () => {
    const form = (name: string): string => `option params: ${JSON.stringify(name)} is not a parameter name; a name is S, then the row and the column, such as S21`;
    for (const name of ["", "S1", "S111", "11", "Y21", "S01", "S10", "SS1", "SS11", "xS21", "S2 1"]) {
      expect(rejection(() => figure(TWO, { params: name }))).toEqual({ code: "E_INPUT", line: undefined, message: form(name) });
    }
    expect(rejection(() => figure(TWO, { params: "S11,,S21" })).message).toBe(form(""));
    expect(rejection(() => figure(TWO, { params: "S11,S21," })).message).toBe(form(""));
    expect(rejection(() => figure("# GHz Z RI\n1 1 1\n", { params: "S11" })).message).toBe('option params: "S11" is not a parameter name; a name is Z, then the row and the column, such as Z21');
  });

  test("a port number over the port count rejects", () => {
    expect(rejection(() => figure(TWO, { params: "S31" }))).toEqual({ code: "E_INPUT", line: undefined, message: 'option params: "S31" names a port over the port count of the file, which is 2' });
    expect(rejection(() => figure(TWO, { params: "S13" })).code).toBe("E_INPUT");
    expect(figure(THREE, { params: "S33" }).figure.data.length).toBe(1);
    expect(rejection(() => figure(THREE, { params: "S34" })).code).toBe("E_INPUT");
  });

  test("a name two times rejects", () => {
    expect(rejection(() => figure(TWO, { params: "S21,S11,s21" }))).toEqual({ code: "E_INPUT", line: undefined, message: 'option params: "s21" is in the selection two times' });
  });

  test("the option values are checked", () => {
    expect(rejection(() => figure(ONE_MA, { view: "smith" as never })).message).toBe("option view must be one of db, phase, vswr");
    expect(rejection(() => figure(ONE_MA, { params: 5 as never })).message).toBe("option params must be a string");
    expect(rejection(() => figure(ONE_MA, { title: 5 as never })).message).toBe("option title must be a string");
    expect(rejection(() => figure(ONE_MA, { ports: 9 })).message).toBe("option ports must be an integer from 1 to 4");
    expect(rejection(() => figure(ONE_MA, { view: "smith" as never })).code).toBe("E_INPUT");
  });

  test("the option ports reaches the reader", () => {
    const oneLine = "# GHz S RI\n1 11 -11 12 -12 13 -13 21 -21 22 -22 23 -23 31 -31 32 -32 33 -33\n";
    expect(figure(oneLine, { ports: 3 }).figure.data.length).toBe(9);
  });
});

describe("the view vswr", () => {
  test("without params, the view draws each reflection parameter", () => {
    const text = "# GHz S MA\n1 0.5 0 0.9 0 0.9 0 0.2 0\n";
    const fig = figure(text, { view: "vswr" }).figure;
    expect(fig.data.map((t) => t.name)).toEqual(["S11", "S22"]);
    expect((fig.data[0] as { y: number[] }).y).toEqual([3]);
    expect((fig.data[1] as { y: number[] }).y[0]).toBeCloseTo(1.5, 12);
    const four = FOUR.replace("RI", "DB").replace(/ (\d\d) -/g, " -$1 -");
    expect(figure(four, { view: "vswr" }).figure.data.map((t) => t.name)).toEqual(["S11", "S22", "S33", "S44"]);
  });

  test("a parameter that is not a reflection parameter rejects", () => {
    const text = "# GHz S MA\n1 0.5 0 0.9 0 0.9 0 0.2 0\n";
    expect(rejection(() => figure(text, { view: "vswr", params: "S22,S21" }))).toEqual({
      code: "E_INPUT",
      line: undefined,
      message: 'option params: the view vswr is for a reflection parameter such as S11; "S21" is not one',
    });
    expect(figure(text, { view: "vswr", params: "s22" }).figure.data.map((t) => t.name)).toEqual(["S22"]);
  });

  test("a file of the kind Y or Z rejects", () => {
    expect(rejection(() => figure("# GHz Y MA\n1 0.5 0\n", { view: "vswr" }))).toEqual({ code: "E_INPUT", line: undefined, message: "the view vswr needs S-parameters; this file holds Y-parameters" });
    expect(rejection(() => figure("# GHz Z MA\n1 0.5 0\n", { view: "vswr" })).message).toBe("the view vswr needs S-parameters; this file holds Z-parameters");
  });

  test("a magnitude of 1 or more is dropped with one warning", () => {
    const { figure: fig, warnings } = figure("# GHz S MA\n1 0.5 0\n2 1 0\n3 0.2 0\n4 1.5 0\n", { view: "vswr" });
    expect((fig.data[0] as { x: number[] }).x).toEqual([1, 3]);
    expect((fig.data[0] as { y: number[] }).y[0]).toBe(3);
    expect(warnings).toEqual(["line 3: the view vswr drops 2 point(s) that have no finite value; the first point is on this line"]);
  });
});

describe("a point with no value in dB", () => {
  const ZERO = "# GHz S MA\n! c\n1 0 0 0.5 0 0.5 0 0 0\n2 0.5 0 0.5 0 0.5 0 0 0\n3 0.5 0 0 0 0.5 0 0.5 0\n";

  test("the point is dropped from its trace only, with one warning for the figure", () => {
    const { figure: fig, warnings } = figure(ZERO);
    const byName = Object.fromEntries(fig.data.map((t) => [t.name as string, t as { x: number[]; y: number[] }]));
    expect(byName.S11!.x).toEqual([2, 3]);
    expect(byName.S11!.y.length).toBe(2);
    expect(byName.S21!.x).toEqual([1, 2]);
    expect(byName.S12!.x).toEqual([1, 2, 3]);
    expect(byName.S22!.x).toEqual([3]);
    expect(warnings).toEqual(["line 3: the view db drops 4 point(s) that have no finite value; the first point is on this line"]);
  });

  test("the warning names the line of the first dropped point", () => {
    const { warnings } = figure(ZERO, { params: "S21" });
    expect(warnings).toEqual(["line 5: the view db drops 1 point(s) that have no finite value; the first point is on this line"]);
  });

  test("the view phase drops no point", () => {
    const { figure: fig, warnings } = figure(ZERO, { view: "phase" });
    expect(warnings).toEqual([]);
    expect((fig.data[0] as { x: number[] }).x).toEqual([1, 2, 3]);
  });

  test("a selected parameter with no point left rejects", () => {
    expect(rejection(() => figure("# GHz S MA\n1 0 0\n2 0 10\n"))).toEqual({ code: "E_INPUT", line: undefined, message: "the parameter S11 has no point with a finite value in the view db" });
    expect(rejection(() => figure("# GHz S MA\n1 1 0\n", { view: "vswr" })).message).toBe("the parameter S11 has no point with a finite value in the view vswr");
  });

  test("the warning of the reader comes before the warning of the view", () => {
    const { warnings } = figure("# GHz S MA\n1 0 0\n# MHz\n2 0.5 10\n");
    expect(warnings).toEqual(["line 3: the reader ignores a second option line", "line 2: the view db drops 1 point(s) that have no finite value; the first point is on this line"]);
  });

  test("the x values of a trace with no dropped point are the frequencies", () => {
    const { figure: fig } = figure(ONE_MA);
    expect((fig.data[0] as { x: number[] }).x).toEqual([100, 200, 300]);
  });
});

test("a comma cannot replace the separator between options", () => {
  expect(() => readTouchstone("# MHz,RI\n1 0.5 10\n")).toThrow();
});
