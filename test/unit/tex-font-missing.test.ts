// A TeX font that no bundle holds ends the run with a log line about a missing TFM file. The render reads that line and rejects
// with E_UNSUPPORTED that names the font. It never shows the raw TeX error as a stage input error.
import { describe, expect, test } from "bun:test";
import { firstTexError, fontNotLoadable } from "../../src/tex/render.ts";

describe("the log line of a font that the TFM lookup does not find", () => {
  test("a font with a size gives the font name of TeX and the TFM file", () => {
    expect(fontNotLoadable("Font TS1/cmr/m/n/10=tcrm1000 at 10.0pt not loadable: Metric (TFM) file not found.")).toEqual({
      font: "TS1/cmr/m/n/10",
      file: "tcrm1000",
    });
  });

  test("a font set with \\font, with the size by `at` or by `scaled` or with no size, gives the same shape", () => {
    expect(fontNotLoadable("Font \\x=nosuchfont at 12.0pt not loadable: Metric (TFM) file not found.")).toEqual({ font: "\\x", file: "nosuchfont" });
    expect(fontNotLoadable("Font \\x=nosuchfont scaled 1200 not loadable: Metric (TFM) file not found.")).toEqual({ font: "\\x", file: "nosuchfont" });
    expect(fontNotLoadable("Font \\x=nosuchfont not loadable: Metric (TFM) file not found.")).toEqual({ font: "\\x", file: "nosuchfont" });
  });

  test("any other message gives nothing, so the render keeps its stage input error", () => {
    expect(fontNotLoadable("Undefined control sequence.")).toBeUndefined();
    expect(fontNotLoadable("Font \\x=cmr10 at 10.0pt not loadable: Bad metric (TFM) file.")).toBeUndefined();
    expect(fontNotLoadable("Font \\x=cmr10 not loadable: Metric (TFM) file not found. extra text")).toBeUndefined();
    expect(fontNotLoadable("")).toBeUndefined();
  });

  test("TeX breaks a log line after 79 characters, and the first error joins the lines of the break, so a long message is whole", () => {
    const whole = "Font TS1/cmr/m/n/10=tcrm1000 at 10.0pt not loadable: Metric (TFM) file not found.";
    const first = `! ${whole}`.slice(0, 79);
    const log = [`${first}`, `${`! ${whole}`.slice(79)}`, "<to be read again> ", "                   \\textdegree ", "l.7 \\node {20\\textdegree", "                       };"].join("\n");
    expect(first.length).toBe(79);
    expect(firstTexError(log, "")).toEqual({ message: whole, line: 7 });
  });

  test("a break inside a blank keeps the blank, and an error line of the full width at the end of the log is read as it is", () => {
    const whole = `Package xkeyval Error: ${"a".repeat(40)} ${"b".repeat(30)}`;
    const text = `! ${whole}`;
    const at = text.indexOf(" b");
    // The line breaks after 79 characters. Here the 80th character is the blank, so the next line starts with it.
    const padded = `! Package xkeyval Error: ${"a".repeat(40)}`.padEnd(79, "a");
    expect(padded.length).toBe(79);
    const log = [padded, ` ${"b".repeat(30)}`, "l.4 x"].join("\n");
    expect(firstTexError(log, "").message).toBe(`${padded.slice(2)} ${"b".repeat(30)}`);
    expect(at).toBeGreaterThan(0);
    let last: unknown;
    try {
      last = firstTexError(`! ${"x".repeat(77)}`, "");
    } catch (e) {
      last = e;
    }
    expect(last).toEqual({ message: "x".repeat(77), line: undefined });
  });

  test("an error line of 78 characters is whole, and the line after it stays out of the message", () => {
    const line = `! ${"y".repeat(76)}`;
    expect(line.length).toBe(78);
    expect(firstTexError([line, "l.5 text"].join("\n"), "")).toEqual({ message: "y".repeat(76), line: 5 });
  });

  test("a line of text before the font name does not give a font", () => {
    expect(fontNotLoadable("TeX stopped: Font \\x=nosuchfont at 1.0pt not loadable: Metric (TFM) file not found.")).toBeUndefined();
  });

  test("a message that is shorter than a log line does not take the next line", () => {
    const log = ["! Undefined control sequence.", "l.3 \\foo", "        bar"].join("\n");
    expect(firstTexError(log, "")).toEqual({ message: "Undefined control sequence.", line: 3 });
  });

  test("a message of two breaks is whole, and a log with no error line gives the default text", () => {
    const whole = `Package pgfkeys Error: I do not know the key '/tikz/${"k".repeat(120)}', to which you passed no value.`;
    const text = `! ${whole}`;
    const log = [text.slice(0, 79), text.slice(79, 158), text.slice(158), "l.2 x"].join("\n");
    expect(firstTexError(log, "").message).toBe(whole);
    expect(firstTexError("no bang here", "")).toEqual({ message: "TeX produced no output", line: undefined });
  });

  test("a long line of one word gives nothing and does not take long to read", () => {
    const long = `Font ${"x".repeat(200000)}`;
    expect(fontNotLoadable(long)).toBeUndefined();
  });
});
