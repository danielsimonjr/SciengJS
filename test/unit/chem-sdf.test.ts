import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkSdfRecord,
  MAX_SDF_FIELDS,
  MAX_SDF_GRID,
  MAX_SDF_NAME_CHARS,
  MAX_SDF_RECORDS,
  MAX_SDF_VALUE_CHARS,
  readSdf,
  selectSdfRecord,
  type SdfRecord,
} from "../../src/chem/sdf.ts";
import { checkMolfile } from "../../src/chem/source.ts";

const CORPUS = fileURLToPath(new URL("../corpus/sdf/", import.meta.url));
const corpus = (file: string): string => readFileSync(join(CORPUS, file), "utf8");
const ETHANOL = readFileSync(fileURLToPath(new URL("../corpus/mol/ethanol.mol", import.meta.url)), "utf8");
/** The Molfile of ethanol with no `$$$$` line: 10 lines. */
const MOL = ETHANOL.slice(0, ETHANOL.indexOf("M  END") + 7);

/** The fault of a call: its code, its message and its line. */
function fault(run: () => unknown): { code?: string; message?: string; line?: number } {
  try {
    run();
  } catch (error) {
    const { code, message, line } = error as { code?: string; message?: string; line?: number };
    return line === undefined ? { code, message } : { code, message, line };
  }
  return {};
}

describe("readSdf: the records", () => {
  test("the limits are the limits of the design", () => {
    expect([MAX_SDF_RECORDS, MAX_SDF_FIELDS, MAX_SDF_NAME_CHARS, MAX_SDF_VALUE_CHARS, MAX_SDF_GRID]).toEqual([1000, 64, 80, 1000, 64]);
  });

  test("one record gives its number, its line, its name, its Molfile and its fields", () => {
    const records = readSdf(corpus("one.sdf"));
    expect(records).toEqual([
      {
        number: 1,
        line: 1,
        name: "ethanol",
        molfile: MOL,
        fields: [
          { name: "NAME", value: "ethanol", line: 11 },
          { name: "FORMULA", value: "C2H6O", line: 14 },
          { name: "BOILING.POINT", value: "78.2", line: 17 },
        ],
      },
    ]);
  });

  test("three records keep the order of the file, and a value of two lines has a line feed", () => {
    const records = readSdf(corpus("three.sdf"));
    expect(records.map((record) => [record.number, record.line, record.name])).toEqual([
      [1, 1, "ethanol"],
      [2, 18, "glycine zwitterion"],
      [3, 41, "benzene"],
    ]);
    expect(records[1]?.fields).toEqual([
      { name: "NAME", value: "glycine", line: 33 },
      { name: "COMMENT", value: "a zwitterion at pH 7\nwith two lines & a <tag>", line: 36 },
    ]);
    expect(records[1]?.molfile.endsWith("M  CHG  2   1   1   4  -1\nM  END\n")).toBe(true);
  });

  test("a Molfile with no data field and no $$$$ line is one record", () => {
    expect(readSdf(MOL)).toEqual([{ number: 1, line: 1, name: "ethanol", molfile: MOL, fields: [] }]);
    expect(readSdf(MOL.trimEnd())).toEqual([{ number: 1, line: 1, name: "ethanol", molfile: MOL, fields: [] }]);
  });

  test("the last record needs no $$$$ line, and empty lines after the last $$$$ are ignored", () => {
    const two = MOL + "$$$$\n" + MOL + ">  <A>\n1\n";
    expect(readSdf(two).map((record) => [record.number, record.line, record.fields])).toEqual([
      [1, 1, []],
      [2, 12, [{ name: "A", value: "1", line: 22 }]],
    ]);
    expect(readSdf(MOL + "$$$$\n\n  \n\n")).toHaveLength(1);
  });

  test("CR LF and CR line ends give the same records as LF", () => {
    const lf = readSdf(corpus("three.sdf"));
    expect(readSdf(corpus("three.sdf").replaceAll("\n", "\r\n"))).toEqual(lf);
    expect(readSdf(corpus("three.sdf").replaceAll("\n", "\r"))).toEqual(lf);
  });

  test("a record with an empty first line has no name", () => {
    const record = readSdf(MOL.replace("ethanol", ""))[0] as SdfRecord;
    expect(Object.hasOwn(record, "name")).toBe(false);
    expect(readSdf(MOL.replace("ethanol", "  ethanol  "))[0]?.name).toBe("ethanol");
  });

  test("blanks after $$$$ and after M  END are permitted, and blanks before them are not", () => {
    expect(readSdf(MOL.replace("M  END", "M  END  ") + "$$$$  \n" + MOL)).toHaveLength(2);
    expect(fault(() => readSdf(MOL + " $$$$\n"))).toEqual({ code: "E_INPUT", message: "SDF line 11: the line is not a data header, an empty line or $$$$", line: 11 });
    expect(fault(() => readSdf(MOL.replace("M  END", " M  END")))).toEqual({ code: "E_INPUT", message: "SDF line 1: record 1 has no line M  END", line: 1 });
  });
});

describe("readSdf: the data fields", () => {
  const withFields = (text: string): string => MOL + text + "$$$$\n";
  const fields = (text: string) => readSdf(withFields(text))[0]?.fields;

  test("the header takes the name between the first < and the next >, and ignores its other text", () => {
    expect(fields("> 25 <MELTING.POINT> (12)\n179\n\n")).toEqual([{ name: "MELTING.POINT", value: "179", line: 11 }]);
    expect(fields("><A>\nx\n\n")).toEqual([{ name: "A", value: "x", line: 11 }]);
    expect(fields(">  <A B> <C>\nx\n\n")).toEqual([{ name: "A B", value: "x", line: 11 }]);
  });

  test("a value can have no line, and it ends at an empty line or at $$$$", () => {
    expect(fields(">  <A>\n\n>  <B>\n1\n")).toEqual([
      { name: "A", value: "", line: 11 },
      { name: "B", value: "1", line: 13 },
    ]);
    expect(fields(">  <A>\n")).toEqual([{ name: "A", value: "", line: 11 }]);
    expect(fields(">  <A>\n  \n")).toEqual([{ name: "A", value: "", line: 11 }]);
  });

  test("a value line that starts with > belongs to the value", () => {
    expect(fields(">  <A>\n1\n> <B>\n\n")).toEqual([{ name: "A", value: "1\n> <B>", line: 11 }]);
  });

  test("a line that starts with $$$$ and has more text is a line of the value", () => {
    expect(fields(">  <A>\n$$$$x\n\n")).toEqual([{ name: "A", value: "$$$$x", line: 11 }]);
  });

  test("a value keeps its blanks, and many empty lines between the fields are permitted", () => {
    expect(fields(">  <A>\n  a  b \n\n\n\n>  <B>\n2\n\n")).toEqual([
      { name: "A", value: "  a  b ", line: 11 },
      { name: "B", value: "2", line: 16 },
    ]);
  });

  test("a header with no name in angle brackets rejects", () => {
    for (const header of ["> 25", ">", "> <>", "> <A", "> A>", "> >A<"]) {
      expect(fault(() => readSdf(withFields(header + "\nx\n\n")))).toEqual({
        code: "E_INPUT",
        message: "SDF line 11: the data header has no field name in angle brackets",
        line: 11,
      });
    }
  });

  test("the limit of a field name is 80 characters", () => {
    expect(fields(`>  <${"N".repeat(80)}>\nx\n\n`)?.[0]?.name).toHaveLength(80);
    expect(fault(() => readSdf(withFields(`>  <${"N".repeat(81)}>\nx\n\n`)))).toEqual({
      code: "E_LIMIT",
      message: "SDF line 11: the field name has 81 characters; the limit is 80 characters",
      line: 11,
    });
  });

  test("the limit of a value is 1000 characters, and a line feed between two lines counts", () => {
    expect(fields(`>  <A>\n${"e".repeat(1000)}\n\n`)?.[0]?.value).toHaveLength(1000);
    expect(fields(`>  <A>\n${"e".repeat(499)}\n${"f".repeat(500)}\n\n`)?.[0]?.value).toHaveLength(1000);
    expect(fault(() => readSdf(withFields(`>  <A>\n${"e".repeat(1001)}\n\n`)))).toEqual({
      code: "E_LIMIT",
      message: "SDF line 12: the value of the field A has more than 1000 characters",
      line: 12,
    });
    expect(fault(() => readSdf(withFields(`>  <A>\n${"e".repeat(500)}\n${"f".repeat(500)}\n\n`)))).toEqual({
      code: "E_LIMIT",
      message: "SDF line 13: the value of the field A has more than 1000 characters",
      line: 13,
    });
  });

  test("the limit of the fields of one record is 64", () => {
    const many = (count: number): string => Array.from({ length: count }, (_, i) => `>  <F${i}>\n${i}\n\n`).join("");
    expect(fields(many(64))).toHaveLength(64);
    expect(fault(() => readSdf(withFields(many(65)))).message).toBe("SDF line 203: record 1 has more than 64 data fields");
  });

  test("the same name in two records is permitted, and in one record it rejects", () => {
    expect(readSdf(withFields(">  <A>\n1\n\n") + withFields(">  <A>\n2\n\n"))).toHaveLength(2);
    expect(fault(() => readSdf(withFields(">  <A>\n1\n\n>  <B>\n\n>  <A>\n2\n\n")))).toEqual({
      code: "E_INPUT",
      message: "SDF line 16: record 1 has two data fields with the name A",
      line: 16,
    });
  });

  test("the first line of a Molfile has the limit of 80 characters", () => {
    expect(readSdf(MOL.replace("ethanol", "e".repeat(80)))[0]?.name).toHaveLength(80);
    expect(fault(() => readSdf(MOL + "$$$$\n" + MOL.replace("ethanol", "e".repeat(81))))).toEqual({
      code: "E_LIMIT",
      message: "SDF line 12: the first line of record 2 has 81 characters; the limit is 80 characters",
      line: 12,
    });
  });
});

describe("readSdf: the rejections", () => {
  test("a source with no record rejects", () => {
    for (const source of ["", "\n\n", "  \n"]) {
      expect(fault(() => readSdf(source))).toEqual({ code: "E_INPUT", message: "the SD file holds no record" });
    }
  });

  test("a control character rejects before the scan, and a tab is a control character", () => {
    expect(fault(() => readSdf(MOL + ">  <A>\na\tb\n\n$$$$\n"))).toEqual({
      code: "E_INPUT",
      message: `the SD file holds the control character U+0009 at position ${MOL.length + 9}`,
    });
  });

  test("the record limit counts the $$$$ lines and the last record with no $$$$ line", () => {
    const record = MOL + "$$$$\n";
    expect(readSdf(record.repeat(MAX_SDF_RECORDS))).toHaveLength(MAX_SDF_RECORDS);
    expect(readSdf(record.repeat(MAX_SDF_RECORDS - 1) + MOL)).toHaveLength(MAX_SDF_RECORDS);
    expect(readSdf(record.repeat(MAX_SDF_RECORDS) + "\n \n")).toHaveLength(MAX_SDF_RECORDS);
    const over = { code: "E_LIMIT", message: "the SD file has more than 1000 records" };
    expect(fault(() => readSdf(record.repeat(MAX_SDF_RECORDS + 1)))).toEqual(over);
    expect(fault(() => readSdf(record.repeat(MAX_SDF_RECORDS) + MOL))).toEqual(over);
    expect(fault(() => readSdf(record.repeat(MAX_SDF_RECORDS) + "x"))).toEqual(over);
  });

  test("the record limit rejects before the reader reads a record", () => {
    // The first record has no Molfile. The limit is the error, so the count ran first.
    expect(fault(() => readSdf("$$$$\n".repeat(MAX_SDF_RECORDS + 1))).message).toBe("the SD file has more than 1000 records");
    expect(fault(() => readSdf("$$$$\n".repeat(MAX_SDF_RECORDS))).message).toBe("SDF line 1: record 1 holds no Molfile");
  });

  test("a record with only empty lines, and a record with no M  END, reject with the line of the record", () => {
    expect(fault(() => readSdf(MOL + "$$$$\n \n\n$$$$\n"))).toEqual({ code: "E_INPUT", message: "SDF line 12: record 2 holds no Molfile", line: 12 });
    expect(fault(() => readSdf(MOL + "$$$$\nethanol\n\n"))).toEqual({ code: "E_INPUT", message: "SDF line 12: record 2 has no line M  END", line: 12 });
    expect(fault(() => readSdf(MOL + "$$$$\n\nx\n$$$$\n"))).toEqual({ code: "E_INPUT", message: "SDF line 12: record 2 has no line M  END", line: 12 });
  });

  const bad = join(CORPUS, "bad");
  const expected = JSON.parse(readFileSync(join(bad, "expected.json"), "utf8")) as Record<string, { code: string; message: string; line?: number }>;

  test("each bad source of the corpus has an expected error", () => {
    expect(Object.keys(expected).sort()).toEqual(readdirSync(bad).filter((file) => file.endsWith(".sdf")).sort());
  });

  for (const [file, want] of Object.entries(expected)) {
    test(`${file} rejects with ${want.code}`, () => {
      expect(fault(() => readSdf(readFileSync(join(bad, file), "utf8")).forEach((record) => checkSdfRecord(record)))).toEqual(want);
    });
  }
});

describe("selectSdfRecord and checkSdfRecord", () => {
  const records = readSdf(corpus("three.sdf"));

  test("a number selects its record", () => {
    expect(selectSdfRecord(records, 1).name).toBe("ethanol");
    expect(selectSdfRecord(records, 3).name).toBe("benzene");
  });

  test("a number over the count rejects with the two numbers", () => {
    expect(fault(() => selectSdfRecord(records, 4))).toEqual({ code: "E_INPUT", message: "the option record is 4; the SD file has 3 records" });
    expect(fault(() => selectSdfRecord(records.slice(0, 1), 2))).toEqual({ code: "E_INPUT", message: "the option record is 2; the SD file has 1 record" });
  });

  test("the check of a record gives the result of the Molfile check", () => {
    expect(checkSdfRecord(records[1] as SdfRecord)).toEqual(checkMolfile((records[1] as SdfRecord).molfile));
    expect(checkSdfRecord(records[2] as SdfRecord)).toMatchObject({ atoms: 6, bonds: 6 });
  });

  test("a fault of a Molfile line has the source line, and a limit has the first line of the record", () => {
    const broken = MOL.replace("  2  3  1  0", "  2  2  1  0");
    const second = readSdf(MOL + "$$$$\n" + broken)[1] as SdfRecord;
    expect(fault(() => checkSdfRecord(second))).toEqual({ code: "E_INPUT", message: "SDF record 2: Molfile line 9: the bond joins an atom to itself", line: 20 });
    const noAtom = readSdf(MOL + "$$$$\n" + MOL.replace("  3  2  0", "  0  2  0"))[1] as SdfRecord;
    expect(fault(() => checkSdfRecord(noAtom))).toEqual({ code: "E_INPUT", message: "SDF record 2: Molfile line 4: the Molfile has no atom", line: 15 });
    const short = readSdf(MOL + "$$$$\n" + MOL.replace("  3  2  0", "  3  9  0"))[1] as SdfRecord;
    expect(fault(() => checkSdfRecord(short))).toEqual({ code: "E_INPUT", message: "SDF record 2: the Molfile ends before its 3 atom lines and 9 bond lines", line: 12 });
  });

  test("the Molfile check of the type mol gives no line", () => {
    expect(fault(() => checkMolfile(MOL.replace("  2  3  1  0", "  2  2  1  0")))).toEqual({ code: "E_INPUT", message: "Molfile line 9: the bond joins an atom to itself" });
  });
});
