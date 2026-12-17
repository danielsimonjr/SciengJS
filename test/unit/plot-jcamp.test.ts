import { describe, expect, test } from "bun:test";
import {
  MAX_JCAMP_LINE_CHARS,
  MAX_JCAMP_POINTS,
  MAX_JCAMP_RECORDS,
  MAX_JCAMP_VALUE_CHARS,
  decodeAsdfLine,
  jcampToFigure,
  readJcamp,
} from "../../src/plot/jcamp.ts";
import { plotToSvg } from "../../src/plot/plotter.ts";
import { ASDF_FORMS, dif, dup, encodeXyData, infraredSpectrum, jcampFile, sqz } from "../support/jcamp-encode.ts";

function caught(run: () => unknown): { code?: string; line?: number; column?: number; message: string } {
  try {
    run();
  } catch (error) {
    return error as { code?: string; line?: number; column?: number; message: string };
  }
  return { message: "no error" };
}

const decode = (text: string, room = 1000) => decodeAsdfLine(text, 7, room);

describe("decodeAsdfLine: hand-written expansions", () => {
  test("AFFN: blanks, tabs and commas separate the numbers", () => {
    expect(decode("100 1 2 3")).toEqual({ x: 100, ys: [1, 2, 3], dif: false });
    expect(decode("  100.5,\t-1.25 , .5,3.")).toEqual({ x: 100.5, ys: [-1.25, 0.5, 3], dif: false });
  });

  test("AFFN: an exponent needs a sign, and belongs to its number", () => {
    expect(decode("1.5E+2 2e-1 30E+0").ys).toEqual([0.2, 30]);
    expect(decode("1.5E+2 2e-1").x).toBe(150);
  });

  test("an E with no sign is the SQZ character of +5", () => {
    expect(decode("1 2E3 4e5")).toEqual({ x: 1, ys: [2, 53, 4, -55], dif: false });
  });

  test("an E before a sign with no digit after it is the SQZ character", () => {
    expect(decode("1 2E 7").ys).toEqual([2, 5, 7]);
    expect(decode("1 2E+7").ys).toEqual([2e7]);
    expect(decode("1 2E34").ys).toEqual([2, 534]);
    expect(caught(() => decode("1 2E+ 7"))).toMatchObject({ code: "E_INPUT", column: 5 });
  });

  test("PAC: a sign starts a number with no blank before it", () => {
    expect(decode("100+1-2+30-40")).toEqual({ x: 100, ys: [1, -2, 30, -40], dif: false });
    expect(decode("-100-1 +2").x).toBe(-100);
  });

  test("SQZ: each character gives the sign and the first digit", () => {
    expect(decode("5@ABCDEFGHI").ys).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(decode("5abcdefghi").ys).toEqual([-1, -2, -3, -4, -5, -6, -7, -8, -9]);
    expect(decode("5A00b5@I9.5").ys).toEqual([100, -25, 0, 99.5]);
    expect(decode("A00 1").x).toBe(100);
  });

  test("DIF: each character gives a difference from the value before it", () => {
    expect(decode("5@%JKLMNOPQR").ys).toEqual([0, 0, 1, 3, 6, 10, 15, 21, 28, 36, 45]);
    expect(decode("5@jklmnopqr").ys).toEqual([0, -1, -3, -6, -10, -15, -21, -28, -36, -45]);
    expect(decode("5A000J00j5")).toEqual({ x: 5, ys: [1000, 1100, 1085], dif: true });
  });

  test("DIF: the flag tells that the last value is a difference", () => {
    expect(decode("5 10J").dif).toBe(true);
    expect(decode("5 10J 12").dif).toBe(false);
    expect(decode("5 10JT").dif).toBe(true);
    expect(decode("5 10J 12T").dif).toBe(false);
    expect(decode("5 10J 12T").ys).toEqual([10, 11, 12, 12]);
  });

  test("DUP: the value before it occurs that many times in total", () => {
    expect(decode("5A0T").ys).toEqual([10, 10]);
    expect(decode("5 7U 8V").ys).toEqual([7, 7, 7, 8, 8, 8, 8]);
    expect(decode("5 1V 2W 3X 4Y 5Z 6s").ys.length).toBe(4 + 5 + 6 + 7 + 8 + 9);
    expect(decode("5 6s").ys).toEqual(new Array(9).fill(6));
    expect(decode("5 1S2").ys).toEqual(new Array(12).fill(1));
    expect(decode("5 1S 2").ys).toEqual([1, 2]);
  });

  test("DUP after a DIF repeats the difference", () => {
    expect(decode("100A000J000JU%T").ys).toEqual([1000, 2000, 2001, 2002, 2003, 2003, 2003]);
    expect(decode("1@JV").ys).toEqual([0, 1, 2, 3, 4]);
    expect(decode("1D0jU").ys).toEqual([40, 39, 38, 37]);
  });

  test("a DIF after a DUP of a value starts from the repeated value", () => {
    expect(decode("1 5UK").ys).toEqual([5, 5, 5, 7]);
  });

  test("the bad lines reject with E_INPUT, the line and the column", () => {
    expect(caught(() => decode("1 2 ?"))).toMatchObject({ code: "E_INPUT", line: 7, column: 5 });
    expect(caught(() => decode("1 2 #"))).toMatchObject({ code: "E_INPUT", line: 7, column: 5 });
    expect(caught(() => decode("J 2"))).toMatchObject({ code: "E_INPUT", line: 7, column: 1 });
    expect(caught(() => decode("S 2"))).toMatchObject({ code: "E_INPUT", line: 7, column: 1 });
    expect(caught(() => decode("1J"))).toMatchObject({ code: "E_INPUT", line: 7, column: 2 });
    expect(caught(() => decode("1 S"))).toMatchObject({ code: "E_INPUT", line: 7, column: 3 });
    expect(caught(() => decode("1 2ST"))).toMatchObject({ code: "E_INPUT", line: 7, column: 5 });
    expect(caught(() => decode("1 2S.5"))).toMatchObject({ code: "E_INPUT", line: 7, column: 4 });
    expect(caught(() => decode("1 2 1.2.3"))).toMatchObject({ code: "E_INPUT", line: 7, column: 5 });
    expect(caught(() => decode("1 2 +"))).toMatchObject({ code: "E_INPUT", line: 7, column: 5 });
    expect(caught(() => decode("1 2 ."))).toMatchObject({ code: "E_INPUT", line: 7, column: 5 });
    expect(caught(() => decode("1 9E+999"))).toMatchObject({ code: "E_INPUT", line: 7, column: 3 });
    expect(caught(() => decode("100"))).toMatchObject({ code: "E_INPUT", line: 7, column: 1 });
    expect(caught(() => decode("1 2 ?")).message).toContain("line 7, column 5");
    expect(caught(() => decode("1 2 1.2.3")).message).toContain("is not a number");
  });

  test("a line with more values than the room rejects before it stores them", () => {
    expect(decode("1 2 3 4", 3).ys).toEqual([2, 3, 4]);
    expect(caught(() => decode("1 2 3 4", 2))).toMatchObject({ code: "E_INPUT", line: 7, column: 7 });
    expect(decode("1 2U", 3).ys).toEqual([2, 2, 2]);
    expect(caught(() => decode("1 2U", 2))).toMatchObject({ code: "E_INPUT", line: 7, column: 4 });
    expect(caught(() => decode("1 2s99999999999", 100000))).toMatchObject({ code: "E_INPUT", column: 4 });
  });

  test("the encoder of the tests and the decoder agree on each character", () => {
    for (let v = -99; v <= 99; v += 1) {
      expect(decode(`1${sqz(v)}`).ys).toEqual([v]);
      expect(decode(`1 1000${dif(v)}`).ys).toEqual([1000, 1000 + v]);
    }
    for (let count = 1; count <= 40; count += 1) expect(decode(`1 3${dup(count)}`).ys.length).toBe(count);
  });
});

const HEAD = [
  "##TITLE=Test spectrum",
  "##JCAMP-DX=4.24",
  "##DATA TYPE=INFRARED SPECTRUM",
  "##XUNITS=1/CM",
  "##YUNITS=ABSORBANCE",
  "##FIRSTX=100",
  "##LASTX=105",
  "##XFACTOR=1",
  "##YFACTOR=0.5",
  "##NPOINTS=6",
];
const file = (head: string[], body: string[]): string => [...head, ...body].join("\n");
const PLAIN = ["##XYDATA=(X++(Y..Y))", "100 2 4 6", "103 8 10 12", "##END="];
const without = (label: string): string[] => HEAD.filter((line) => !line.startsWith(`##${label}=`));
const withValue = (label: string, value: string): string[] => HEAD.map((line) => (line.startsWith(`##${label}=`) ? `##${label}=${value}` : line));

describe("readJcamp: the header records", () => {
  test("a plain file gives the points, the units and the records", () => {
    const spectrum = readJcamp(file(HEAD, PLAIN));
    expect(spectrum.kind).toBe("xydata");
    expect(spectrum.title).toBe("Test spectrum");
    expect(spectrum.xUnits).toBe("1/CM");
    expect(spectrum.yUnits).toBe("ABSORBANCE");
    expect(spectrum.x).toEqual([100, 101, 102, 103, 104, 105]);
    expect(spectrum.y).toEqual([1, 2, 3, 4, 5, 6]);
    expect(spectrum.records.length).toBe(11);
    expect(spectrum.records[2]).toEqual({ label: "DATA TYPE", value: "INFRARED SPECTRUM", line: 3 });
    expect(spectrum.records[10]).toEqual({ label: "XYDATA", value: "(X++(Y..Y))", line: 11 });
  });

  test("a label compares with no case, blank, hyphen, slash or underscore", () => {
    const head = ["##title=T", "##JCAMPDX=5", "##Data_Type=X", "##x units=HZ", "##Y-UNITS=A", "##FIRST X=100", "##LAST/X=105", "##xfactor=1", "##Y FACTOR=0.5", "##N POINTS=6"];
    const spectrum = readJcamp(file(head, ["##xy data= (X++(Y..Y)) ", "100 2 4 6", "103 8 10 12", "##end="]));
    expect(spectrum.y).toEqual([1, 2, 3, 4, 5, 6]);
    expect(spectrum.xUnits).toBe("HZ");
    expect(spectrum.records[2]!.label).toBe("Data_Type");
  });

  test("a comment is dropped from a record, from a data line and from a line of its own", () => {
    const head = HEAD.map((line) => `${line} $$ a comment`);
    const spectrum = readJcamp(file(["$$ made by a test", ...head], ["##XYDATA=(X++(Y..Y)) $$ c", "100 2 4 6 $$ 99", "$$ only a comment", "", "103 8 10 12", "##END= $$ c", "$$ after", "  "]));
    expect(spectrum.y).toEqual([1, 2, 3, 4, 5, 6]);
    expect(spectrum.title).toBe("Test spectrum");
    expect(spectrum.records[0]!.line).toBe(2);
  });

  test("CRLF and CR end a line, and a byte order mark is dropped", () => {
    expect(readJcamp("\uFEFF" + file(HEAD, PLAIN).replaceAll("\n", "\r\n")).y).toEqual([1, 2, 3, 4, 5, 6]);
    expect(readJcamp(file(HEAD, PLAIN).replaceAll("\n", "\r")).y).toEqual([1, 2, 3, 4, 5, 6]);
    expect(caught(() => readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "100 2 4 6", "103 8 ? 12", "##END="]).replaceAll("\n", "\r\n")))).toMatchObject({ line: 13 });
  });

  test("a line with no ## continues the value of the record before it", () => {
    const head = ["##TITLE=Test", " spectrum, part two ", ...HEAD.slice(1)];
    const spectrum = readJcamp(file(head, PLAIN));
    expect(spectrum.title).toBe("Test spectrum, part two");
    expect(spectrum.records[0]).toEqual({ label: "TITLE", value: "Test spectrum, part two", line: 1 });
    const empty = readJcamp(file(["##TITLE=", "late", ...HEAD.slice(1)], PLAIN));
    expect(empty.title).toBe("late");
  });

  test("a comment record and an unknown record are ignored, and json keeps the unknown record", () => {
    const head = [HEAD[0]!, "##=a comment record", "more comment", "##$MY LABEL=7", "##ORIGIN=a test", ...HEAD.slice(1)];
    const spectrum = readJcamp(file(head, PLAIN));
    expect(spectrum.y).toEqual([1, 2, 3, 4, 5, 6]);
    expect(spectrum.records.map((record) => record.label).slice(0, 3)).toEqual(["TITLE", "$MY LABEL", "ORIGIN"]);
    expect(spectrum.records[1]).toEqual({ label: "$MY LABEL", value: "7", line: 4 });
  });

  test("the first record must be TITLE", () => {
    expect(caught(() => readJcamp(file(["##JCAMP-DX=4.24", ...HEAD], PLAIN)))).toMatchObject({ code: "E_INPUT", line: 1 });
    expect(caught(() => readJcamp(file(["text", ...HEAD], PLAIN)))).toMatchObject({ code: "E_INPUT", line: 1 });
    expect(readJcamp(file(["##=c", "text", ...HEAD], PLAIN)).records[0]!.line).toBe(3);
    expect(caught(() => readJcamp(""))).toMatchObject({ code: "E_INPUT" });
  });

  test("a record with no = rejects with its line", () => {
    expect(caught(() => readJcamp(file([...HEAD, "##ORIGIN"], PLAIN)))).toMatchObject({ code: "E_INPUT", line: 11 });
  });

  for (const label of ["JCAMP-DX", "DATA TYPE", "XUNITS", "YUNITS", "FIRSTX", "LASTX", "XFACTOR", "YFACTOR", "NPOINTS"]) {
    test(`a file with no ${label} rejects with E_INPUT and the label`, () => {
      const error = caught(() => readJcamp(file(without(label), PLAIN)));
      expect(error).toMatchObject({ code: "E_INPUT", line: 10 });
      expect(error.message).toContain(`##${label}=`);
    });

    test(`a second ${label} rejects with E_INPUT and its line`, () => {
      expect(caught(() => readJcamp(file([...HEAD, HEAD.find((line) => line.startsWith(`##${label}=`))!], PLAIN)))).toMatchObject({ code: "E_INPUT", line: 11 });
    });
  }

  test("a bad number of the header rejects with the line of its record", () => {
    for (const bad of ["", "abc", "1,5", "1.5.2", "0x10", "1e", "Infinity", "1E999"]) {
      expect(caught(() => readJcamp(file(withValue("FIRSTX", bad), PLAIN)))).toMatchObject({ code: "E_INPUT", line: 6 });
    }
    expect(caught(() => readJcamp(file(withValue("LASTX", "x"), PLAIN)))).toMatchObject({ code: "E_INPUT", line: 7 });
    expect(caught(() => readJcamp(file(withValue("XFACTOR", "0"), PLAIN)))).toMatchObject({ code: "E_INPUT", line: 8 });
    expect(caught(() => readJcamp(file(withValue("YFACTOR", "0.0"), PLAIN)))).toMatchObject({ code: "E_INPUT", line: 9 });
    expect(caught(() => readJcamp(file(withValue("YFACTOR", "?"), PLAIN)))).toMatchObject({ code: "E_INPUT", line: 9 });
    for (const bad of ["0", "-6", "6.0", "6e0", "six", ""]) {
      expect(caught(() => readJcamp(file(withValue("NPOINTS", bad), PLAIN)))).toMatchObject({ code: "E_INPUT", line: 10 });
    }
  });

  test("the numbers of the header take a sign, a point and an exponent", () => {
    const head = withValue("YFACTOR", "+5.E-1").map((line) => (line === "##FIRSTX=100" ? "##FIRSTX=1.0e2" : line));
    expect(readJcamp(file(head, PLAIN)).y).toEqual([1, 2, 3, 4, 5, 6]);
    expect(readJcamp(file(withValue("YFACTOR", "-.5"), PLAIN)).y).toEqual([-1, -2, -3, -4, -5, -6]);
  });

  test("FIRSTX equal to LASTX with more than one point rejects", () => {
    expect(caught(() => readJcamp(file(withValue("LASTX", "100"), PLAIN)))).toMatchObject({ code: "E_INPUT", line: 11 });
  });

  test("a file of one point reads, and its X is FIRSTX", () => {
    const head = withValue("NPOINTS", "1").map((line) => (line.startsWith("##LASTX") ? "##LASTX=100" : line));
    const spectrum = readJcamp(file(head, ["##XYDATA=(X++(Y..Y))", "100 8", "##END="]));
    expect(spectrum.x).toEqual([100]);
    expect(spectrum.y).toEqual([4]);
    expect(caught(() => readJcamp(file(head, ["##XYDATA=(X++(Y..Y))", "100.1 8", "##END="])))).toMatchObject({ code: "E_INPUT", line: 12 });
  });
});

describe("readJcamp: the data lines of XYDATA", () => {
  test("XFACTOR scales the X check, and a descending X axis reads", () => {
    const head = ["##TITLE=T", "##JCAMP-DX=4.24", "##DATA TYPE=X", "##XUNITS=1/CM", "##YUNITS=A", "##FIRSTX=4000", "##LASTX=3000", "##XFACTOR=2", "##YFACTOR=1", "##NPOINTS=5"];
    const spectrum = readJcamp(file(head, ["##XYDATA=(X++(Y..Y))", "2000 1 2 3", "1625 4 5", "##END="]));
    expect(spectrum.x).toEqual([4000, 3750, 3500, 3250, 3000]);
    expect(spectrum.y).toEqual([1, 2, 3, 4, 5]);
    expect(caught(() => readJcamp(file(head, ["##XYDATA=(X++(Y..Y))", "4000 1 2 3", "3250 4 5", "##END="])))).toMatchObject({ code: "E_INPUT", line: 12 });
  });

  test("the abscissa check has a tolerance of half a point distance", () => {
    const body = (x: string): string[] => ["##XYDATA=(X++(Y..Y))", "100 2 4 6", `${x} 8 10 12`, "##END="];
    expect(readJcamp(file(HEAD, body("103.49"))).y.length).toBe(6);
    expect(readJcamp(file(HEAD, body("102.51"))).y.length).toBe(6);
    expect(caught(() => readJcamp(file(HEAD, body("103.51"))))).toMatchObject({ code: "E_INPUT", line: 13 });
    expect(caught(() => readJcamp(file(HEAD, body("102.49"))))).toMatchObject({ code: "E_INPUT", line: 13 });
    expect(caught(() => readJcamp(file(HEAD, body("102"))))).toMatchObject({ code: "E_INPUT", line: 13 });
    expect(caught(() => readJcamp(file(HEAD, body("102")))).message).toContain("102");
    expect(caught(() => readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "101 2 4 6", "103 8 10 12", "##END="])))).toMatchObject({ code: "E_INPUT", line: 12 });
  });

  test("the count of the points must be equal to NPOINTS", () => {
    expect(caught(() => readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "100 2 4 6", "103 8 10", "##END="])))).toMatchObject({ code: "E_INPUT", line: 14 });
    expect(caught(() => readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "100 2 4 6", "103 8 10 12 14", "##END="])))).toMatchObject({ code: "E_INPUT", line: 13 });
    expect(caught(() => readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "100 2 4 6", "103 8 10 12", "106 14", "##END="])))).toMatchObject({ code: "E_INPUT", line: 14 });
    expect(caught(() => readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "##END="])))).toMatchObject({ code: "E_INPUT", line: 12 });
    expect(caught(() => readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "100 2 4 6", "103 8 10", "##END="]))).message).toContain("5");
  });

  test("the Y check of a DIF line is compared and dropped", () => {
    expect(readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "100B%JT", "103DJT", "105F", "##END="])).y).toEqual([1, 1, 1.5, 2, 2.5, 3]);
  });

  test("a Y check that differs rejects with the line of the check", () => {
    expect(caught(() => readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "100B%JT", "103EJT", "105F", "##END="])))).toMatchObject({ code: "E_INPUT", line: 13 });
    expect(caught(() => readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "100B%JT", "103DJT", "105G", "##END="])))).toMatchObject({ code: "E_INPUT", line: 14 });
    expect(caught(() => readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "100B%JT", "103EJT", "105F", "##END="]))).message).toContain("Y check");
  });

  test("the X of a line after a DIF line is the X of the check point", () => {
    // The second line starts at point 3 (X 103), the check point, and not at point 4.
    expect(caught(() => readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "100B%JT", "104DJT", "105F", "##END="])))).toMatchObject({ code: "E_INPUT", line: 13 });
  });

  test("a line that does not end with a DIF has no Y check on the next line", () => {
    expect(readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "100B%J D", "104 10 12", "##END="])).y).toEqual([1, 1, 1.5, 2, 5, 6]);
  });

  test("a block that ends with a DIF line and no check line is accepted", () => {
    expect(readJcamp(file(HEAD, ["##XYDATA=(X++(Y..Y))", "100B%JT", "103DJT", "##END="])).y).toEqual([1, 1, 1.5, 2, 2.5, 3]);
  });

  test("a Y check has a small tolerance for a rounded value", () => {
    const head = withValue("NPOINTS", "3").map((line) => (line.startsWith("##LASTX") ? "##LASTX=102" : line));
    expect(readJcamp(file(head, ["##XYDATA=(X++(Y..Y))", "100 1000000J", "101 1000001.5 5", "##END="])).y.length).toBe(3);
    expect(caught(() => readJcamp(file(head, ["##XYDATA=(X++(Y..Y))", "100 1000000J", "101 1000003 5", "##END="])))).toMatchObject({ code: "E_INPUT", line: 13 });
    expect(caught(() => readJcamp(file(head, ["##XYDATA=(X++(Y..Y))", "100 0J", "101 1.00001 5", "##END="])))).toMatchObject({ code: "E_INPUT", line: 13 });
    expect(caught(() => readJcamp(file(head, ["##XYDATA=(X++(Y..Y))", "100 1000000J", "101 999990 5", "##END="])))).toMatchObject({ code: "E_INPUT", line: 13 });
    expect(readJcamp(file(head, ["##XYDATA=(X++(Y..Y))", "100 0J", "101 1.0000001 5", "##END="])).y.length).toBe(3);
    expect(readJcamp(file(head, ["##XYDATA=(X++(Y..Y))", "100 1j", "101 0.0000001 5", "##END="])).y.length).toBe(3);
  });

  for (const form of ASDF_FORMS) {
    test(`the form ${form} of the test spectrum decodes to the same points`, () => {
      const spectrum = infraredSpectrum();
      const read = readJcamp(jcampFile(spectrum, form));
      expect(read.y).toEqual(spectrum.ys.map((y) => y * spectrum.yFactor));
      expect(read.x[0]).toBe(4000);
      expect(read.x[60]).toBe(1000);
      expect(read.x.length).toBe(61);
    });
  }

  test("each line width of the DIF forms decodes to the same points", () => {
    const spectrum = infraredSpectrum(37);
    const want = spectrum.ys.map((y) => y * spectrum.yFactor);
    for (const form of ASDF_FORMS) {
      for (const perLine of [1, 2, 3, 5, 36, 37, 50]) expect(readJcamp(jcampFile(spectrum, form, perLine)).y).toEqual(want);
    }
  });

  test("the DIFDUP form of the test spectrum uses the DUP characters", () => {
    const spectrum = infraredSpectrum();
    const lines = encodeXyData(spectrum.ys, "difdup", 8, (i) => String(4000 - i * 50));
    expect(lines.join("")).toMatch(/[S-Zs]/);
    expect(lines.length).toBe(9);
  });

  test("a shifted DIF value in the middle of a file rejects at the next Y check", () => {
    const spectrum = infraredSpectrum();
    const good = jcampFile(spectrum, "dif").split("\n");
    const at = 12;
    // Change the last difference of one data line by one digit.
    const line = good[at]!;
    const last = line[line.length - 1]!;
    good[at] = line.slice(0, -1) + (last === "0" ? "1" : "0");
    expect(caught(() => readJcamp(good.join("\n")))).toMatchObject({ code: "E_INPUT", line: at + 2 });
  });
});

describe("readJcamp: the peak table", () => {
  const head = ["##TITLE=Test mass spectrum", "##JCAMP-DX=4.24", "##DATA TYPE=MASS SPECTRUM", "##XUNITS=M/Z", "##YUNITS=RELATIVE ABUNDANCE", "##NPOINTS=5"];
  const table = ["##PEAK TABLE=(XY..XY)", "15,20 27,35;29,100", "43, 60 ; 58 , 12", "##END="];

  test("the pairs take a blank, a comma or a semicolon between the numbers", () => {
    const spectrum = readJcamp(file(head, table));
    expect(spectrum.kind).toBe("peaks");
    expect(spectrum.x).toEqual([15, 27, 29, 43, 58]);
    expect(spectrum.y).toEqual([20, 35, 100, 60, 12]);
  });

  test("the factors are optional and scale the peaks", () => {
    const spectrum = readJcamp(file([...head, "##XFACTOR=2", "##YFACTOR=0.5"], table));
    expect(spectrum.x).toEqual([30, 54, 58, 86, 116]);
    expect(spectrum.y).toEqual([10, 17.5, 50, 30, 6]);
    expect(readJcamp(file([...head, "##XFACTOR=2"], table)).y).toEqual([20, 35, 100, 60, 12]);
    expect(readJcamp(file([...head, "##YFACTOR=2"], table)).x).toEqual([15, 27, 29, 43, 58]);
    expect(readJcamp(file([...head, "##FIRSTX=15", "##LASTX=58"], table)).x.length).toBe(5);
  });

  test("a line with an odd count of numbers rejects with its line", () => {
    expect(caught(() => readJcamp(file(head, ["##PEAK TABLE=(XY..XY)", "15,20 27,35", "29,100 43", "##END="])))).toMatchObject({ code: "E_INPUT", line: 9 });
  });

  test("a value that is not a number rejects with its line", () => {
    expect(caught(() => readJcamp(file(head, ["##PEAK TABLE=(XY..XY)", "15,20 27,35", "29,A00", "##END="])))).toMatchObject({ code: "E_INPUT", line: 9 });
    expect(caught(() => readJcamp(file(head, ["##PEAK TABLE=(XY..XY)", "15,20 27,35", "29,1e999", "##END="])))).toMatchObject({ code: "E_INPUT", line: 9 });
  });

  test("the count of the peaks must be equal to NPOINTS", () => {
    expect(caught(() => readJcamp(file(head, [...table.slice(0, 2), "##END="])))).toMatchObject({ code: "E_INPUT", line: 9 });
    expect(caught(() => readJcamp(file(head, [...table.slice(0, 3), "60,1", "##END="])))).toMatchObject({ code: "E_INPUT", line: 10 });
  });

  test("a peak table needs NPOINTS, and more than 5000 peaks reject with E_LIMIT", () => {
    expect(caught(() => readJcamp(file(head.slice(0, 5), table)))).toMatchObject({ code: "E_INPUT", line: 6 });
    expect(caught(() => readJcamp(file([...head.slice(0, 5), "##NPOINTS=5001"], table)))).toMatchObject({ code: "E_LIMIT", line: 6 });
    const many = Array.from({ length: 5000 }, (_unused, i) => `${i},1`);
    expect(readJcamp(file([...head.slice(0, 5), "##NPOINTS=5000"], ["##PEAK TABLE=(XY..XY)", ...many, "##END="])).x.length).toBe(5000);
  });
});

describe("readJcamp: the end, the limits and the rejections", () => {
  test("a file with no END, or with no data table, rejects", () => {
    expect(caught(() => readJcamp(file(HEAD, PLAIN.slice(0, 3))))).toMatchObject({ code: "E_INPUT" });
    expect(caught(() => readJcamp(file(HEAD, PLAIN.slice(0, 3)))).message).toContain("##END=");
    expect(caught(() => readJcamp(file(HEAD, [])))).toMatchObject({ code: "E_INPUT" });
    expect(caught(() => readJcamp(file(HEAD, []))).message).toContain("no data table");
    expect(caught(() => readJcamp(file(HEAD, ["##END="])))).toMatchObject({ code: "E_INPUT", line: 11 });
  });

  test("after END, only empty lines and comments are permitted", () => {
    expect(caught(() => readJcamp(file(HEAD, [...PLAIN, "text"])))).toMatchObject({ code: "E_INPUT", line: 15 });
    expect(caught(() => readJcamp(file(HEAD, [...PLAIN, "##ORIGIN=x"])))).toMatchObject({ code: "E_INPUT", line: 15 });
    expect(caught(() => readJcamp(file(HEAD, [...PLAIN, "", "##TITLE=second"])))).toMatchObject({ code: "E_UNSUPPORTED", line: 16 });
  });

  test("a record other than END after the data lines rejects", () => {
    expect(caught(() => readJcamp(file(HEAD, [...PLAIN.slice(0, 3), "##ORIGIN=x", "##END="])))).toMatchObject({ code: "E_INPUT", line: 14 });
    expect(caught(() => readJcamp(file(HEAD, [...PLAIN.slice(0, 3), "##PEAK TABLE=(XY..XY)", "##END="])))).toMatchObject({ code: "E_UNSUPPORTED", line: 14 });
    expect(caught(() => readJcamp(file(HEAD, [...PLAIN.slice(0, 3), "##XYDATA=(X++(Y..Y))", "##END="])))).toMatchObject({ code: "E_UNSUPPORTED", line: 14 });
    expect(caught(() => readJcamp(file(HEAD, [...PLAIN.slice(0, 3), "##XYPOINTS=(XY..XY)", "##END="])))).toMatchObject({ code: "E_UNSUPPORTED", line: 14 });
    expect(caught(() => readJcamp(file(HEAD, [...PLAIN.slice(0, 3), "##TITLE=x", "##END="])))).toMatchObject({ code: "E_UNSUPPORTED", line: 14 });
  });

  test("a compound file and NTUPLES data reject with E_UNSUPPORTED and the line", () => {
    expect(caught(() => readJcamp(file(withValue("DATA TYPE", "LINK"), PLAIN)))).toMatchObject({ code: "E_UNSUPPORTED", line: 3 });
    expect(caught(() => readJcamp(file(withValue("DATA TYPE", " link "), PLAIN)))).toMatchObject({ code: "E_UNSUPPORTED", line: 3 });
    expect(caught(() => readJcamp(file([...HEAD.slice(0, 2), "##BLOCKS=2", ...HEAD.slice(2)], PLAIN)))).toMatchObject({ code: "E_UNSUPPORTED", line: 3 });
    expect(caught(() => readJcamp(file([...HEAD, "##NTUPLES=NMR SPECTRUM"], PLAIN)))).toMatchObject({ code: "E_UNSUPPORTED", line: 11 });
    expect(caught(() => readJcamp(file([...HEAD, "##DATA CLASS=N TUPLES"], PLAIN)))).toMatchObject({ code: "E_UNSUPPORTED", line: 11 });
    expect(caught(() => readJcamp(file([...HEAD, "##TITLE=inner"], PLAIN)))).toMatchObject({ code: "E_UNSUPPORTED", line: 11 });
    expect(readJcamp(file([...HEAD, "##DATA CLASS=XYDATA"], PLAIN)).y.length).toBe(6);
  });

  test("a data table with a different variable list rejects with E_UNSUPPORTED", () => {
    expect(caught(() => readJcamp(file(HEAD, ["##XYDATA=(XY..XY)", ...PLAIN.slice(1)])))).toMatchObject({ code: "E_UNSUPPORTED", line: 11 });
    expect(caught(() => readJcamp(file(HEAD, ["##XYPOINTS=(XY..XY)", ...PLAIN.slice(1)])))).toMatchObject({ code: "E_UNSUPPORTED", line: 11 });
    expect(caught(() => readJcamp(file(HEAD, ["##PEAK TABLE=(XYW..XYW)", ...PLAIN.slice(1)])))).toMatchObject({ code: "E_UNSUPPORTED", line: 11 });
    expect(caught(() => readJcamp(file(HEAD, ["##XYPOINTS=(X++(Y..Y))", ...PLAIN.slice(1)])))).toMatchObject({ code: "E_UNSUPPORTED", line: 11 });
    expect(caught(() => readJcamp(file(HEAD, ["##PEAK TABLE=(X++(Y..Y))", ...PLAIN.slice(1)])))).toMatchObject({ code: "E_UNSUPPORTED", line: 11 });
    expect(readJcamp(file(HEAD, ["##XYDATA=(x++(y..y))", ...PLAIN.slice(1)])).y.length).toBe(6);
  });

  test("the limits have the values of the design", () => {
    expect([MAX_JCAMP_POINTS, MAX_JCAMP_LINE_CHARS, MAX_JCAMP_RECORDS, MAX_JCAMP_VALUE_CHARS]).toEqual([100000, 1024, 1000, 4096]);
  });

  test("NPOINTS over the point limit rejects with E_LIMIT", () => {
    expect(caught(() => readJcamp(file(withValue("NPOINTS", "100001"), PLAIN)))).toMatchObject({ code: "E_LIMIT", line: 10 });
    expect(caught(() => readJcamp(file(withValue("NPOINTS", "100000"), PLAIN)))).toMatchObject({ code: "E_INPUT", line: 13 });
  });

  test("a file of 100000 points reads", () => {
    const head = withValue("NPOINTS", "100000").map((line) => (line.startsWith("##LASTX") ? "##LASTX=100099" : line));
    const lines: string[] = [];
    for (let i = 0; i < 100000; i += 100) lines.push(`${100 + i} 4S00`);
    const spectrum = readJcamp(file(head, ["##XYDATA=(X++(Y..Y))", ...lines, "##END="]));
    expect(spectrum.y.length).toBe(100000);
    expect(spectrum.y[99999]).toBe(2);
  });

  test("a line over the length limit rejects with E_LIMIT and the line", () => {
    const long = `##ORIGIN=${"a".repeat(MAX_JCAMP_LINE_CHARS - 9)}`;
    expect(readJcamp(file([...HEAD, long], PLAIN)).y.length).toBe(6);
    expect(caught(() => readJcamp(file([...HEAD, `${long}a`], PLAIN)))).toMatchObject({ code: "E_LIMIT", line: 11 });
    expect(caught(() => readJcamp(file(HEAD, [...PLAIN, `$$${"c".repeat(MAX_JCAMP_LINE_CHARS)}`])))).toMatchObject({ code: "E_LIMIT", line: 15 });
  });

  test("more records than the limit reject with E_LIMIT and the line", () => {
    const extra = (count: number): string[] => Array.from({ length: count }, (_unused, i) => `##$K${i}=v`);
    expect(readJcamp(file([...HEAD, ...extra(MAX_JCAMP_RECORDS - 11)], PLAIN)).records.length).toBe(MAX_JCAMP_RECORDS);
    expect(caught(() => readJcamp(file([...HEAD, ...extra(MAX_JCAMP_RECORDS - 10)], PLAIN)))).toMatchObject({ code: "E_LIMIT", line: MAX_JCAMP_RECORDS + 1 });
  });

  test("a value over the length limit rejects with E_LIMIT and the line of the continuation", () => {
    const part = "b".repeat(1000);
    const ok = ["##ORIGIN=" + part, part, part, part, "c".repeat(MAX_JCAMP_VALUE_CHARS - 4004)];
    expect(readJcamp(file([...HEAD, ...ok], PLAIN)).records[10]!.value.length).toBe(MAX_JCAMP_VALUE_CHARS);
    const over = [...ok.slice(0, 4), "c".repeat(MAX_JCAMP_VALUE_CHARS - 4003)];
    expect(caught(() => readJcamp(file([...HEAD, ...over], PLAIN)))).toMatchObject({ code: "E_LIMIT", line: 15 });
  });

  test("a Y value that is not finite after the factor rejects", () => {
    const head = withValue("YFACTOR", "1e300");
    expect(caught(() => readJcamp(file(head, ["##XYDATA=(X++(Y..Y))", "100 2 4 6", "103 8 10 1e+300", "##END="])))).toMatchObject({ code: "E_INPUT" });
  });
});

describe("jcampToFigure", () => {
  test("an XYDATA table gives one trace of lines with the titles of the file", () => {
    const { figure, records } = jcampToFigure(file(withValue("XUNITS", "HZ"), PLAIN));
    expect(figure.data).toEqual([{ type: "scatter", mode: "lines", x: [100, 101, 102, 103, 104, 105], y: [1, 2, 3, 4, 5, 6] }]);
    expect(figure.layout).toEqual({ title: { text: "Test spectrum" }, xaxis: { title: { text: "HZ" } }, yaxis: { title: { text: "ABSORBANCE" } } });
    expect(records.length).toBe(11);
  });

  test("the unit 1/CM reverses the horizontal axis", () => {
    expect(jcampToFigure(file(HEAD, PLAIN)).figure.layout.xaxis).toEqual({ title: { text: "1/CM" }, range: [105, 100] });
    expect(jcampToFigure(file(withValue("XUNITS", " 1 / cm "), PLAIN)).figure.layout.xaxis).toEqual({ title: { text: "1 / cm" }, range: [105, 100] });
    expect(jcampToFigure(file(withValue("XUNITS", "CM"), PLAIN)).figure.layout.xaxis).toEqual({ title: { text: "CM" } });
    expect(jcampToFigure(jcampFile(infraredSpectrum(), "difdup")).figure.layout.xaxis).toEqual({ title: { text: "1/CM" }, range: [4000, 1000] });
  });

  test("one point with the unit 1/CM gives no range", () => {
    const head = withValue("NPOINTS", "1").map((line) => (line.startsWith("##LASTX") ? "##LASTX=100" : line));
    expect(jcampToFigure(file(head, ["##XYDATA=(X++(Y..Y))", "100 8", "##END="])).figure.layout.xaxis).toEqual({ title: { text: "1/CM" } });
  });

  test("an empty title or unit gives no title", () => {
    const head = withValue("TITLE", "").map((line) => (line.startsWith("##XUNITS") ? "##XUNITS=" : line.startsWith("##YUNITS") ? "##YUNITS=" : line));
    expect(jcampToFigure(file(head, PLAIN)).figure.layout).toEqual({});
  });

  test("a peak table gives bars from zero and a trace of markers", () => {
    const head = ["##TITLE=MS", "##JCAMP-DX=4.24", "##DATA TYPE=MASS SPECTRUM", "##XUNITS=M/Z", "##YUNITS=ABUNDANCE", "##NPOINTS=3"];
    const { figure } = jcampToFigure(file(head, ["##PEAK TABLE=(XY..XY)", "15,20 27,35 29,100", "##END="]));
    const shapes = figure.layout.shapes as Array<Record<string, unknown>>;
    expect(shapes.length).toBe(3);
    expect(shapes[2]).toMatchObject({ type: "rect", y0: 0, y1: 100 });
    expect(figure.data.length).toBe(1);
    expect(figure.data[0]).toMatchObject({ mode: "markers", y: [20, 35, 100], name: "ABUNDANCE" });
    expect(figure.layout.title).toEqual({ text: "MS" });
    expect((figure.layout.xaxis as { title: unknown }).title).toEqual({ text: "M/Z" });
    const range = (figure.layout.xaxis as { range: number[] }).range;
    expect(range[0]!).toBeLessThan(range[1]!);
  });

  test("a peak table with the unit 1/CM has a reversed range", () => {
    const head = ["##TITLE=Peaks", "##JCAMP-DX=4.24", "##DATA TYPE=INFRARED PEAK TABLE", "##XUNITS=1/CM", "##YUNITS=", "##NPOINTS=2"];
    const { figure } = jcampToFigure(file(head, ["##PEAK TABLE=(XY..XY)", "1700,0.8 2950,0.4", "##END="]));
    const range = (figure.layout.xaxis as { range: number[] }).range;
    expect(range[0]!).toBeGreaterThan(2950);
    expect(range[1]!).toBeLessThan(1700);
    expect(figure.data[0]).toMatchObject({ name: "peaks" });
  });

  test("the plotter draws the figure, and the title text is escaped", () => {
    const svg = plotToSvg(jcampToFigure(file(withValue("TITLE", "a <b> & c"), PLAIN)).figure).svg;
    expect(svg).toContain("a &lt;b&gt; &amp; c");
    expect(svg).not.toContain("<b>");
    expect(svg).toContain("ABSORBANCE");
    expect(svg.split("<path").length).toBeGreaterThan(1);
  });

  test("the reversed axis draws the first point at the right", () => {
    const svg = plotToSvg(jcampToFigure(file(HEAD, PLAIN)).figure).svg;
    const plain = plotToSvg(jcampToFigure(file(withValue("XUNITS", "HZ"), PLAIN)).figure).svg;
    const firstX = (text: string): number => Number(/<path d="M([\d.]+)/.exec(text)![1]);
    expect(firstX(svg)).toBeGreaterThan(firstX(plain) + 100);
  });
});
