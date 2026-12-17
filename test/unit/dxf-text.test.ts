import { describe, expect, test } from "bun:test";
import { decodeMtext, decodeText } from "../../src/dxf/text.ts";

describe("the special codes of a DXF text", () => {
  test("the percent codes give their signs, in each letter case", () => {
    expect(decodeText("45%%d %%p0.1 %%c20")).toBe("45\u00b0 \u00b10.1 \u00d820");
    expect(decodeText("45%%D %%P0.1 %%C20")).toBe("45\u00b0 \u00b10.1 \u00d820");
    expect(decodeText("100%%%")).toBe("100%");
    expect(decodeText("%%uunder%%u %%oover")).toBe("under over");
  });

  test("a percent sign that starts no code stays", () => {
    expect(decodeText("50% %%x %")).toBe("50% %%x %");
    expect(decodeText("%%")).toBe("%%");
    expect(decodeText("%d")).toBe("%d");
  });

  test("a Unicode code gives its character", () => {
    expect(decodeText("\\U+00e9t\\U+00E9")).toBe("\u00e9t\u00e9");
    expect(decodeText("a\\U+2205b")).toBe("a\u2205b");
  });

  test("a Unicode code with fewer than four hexadecimal digits stays", () => {
    expect(decodeText("\\U+12g4")).toBe("\\U+12g4");
    expect(decodeText("\\U+123")).toBe("\\U+123");
    expect(decodeText("\\U-0041 \\u+0041 U+0041")).toBe("\\U-0041 \\u+0041 U+0041");
  });

  test("a TEXT keeps the format codes of an MTEXT", () => {
    expect(decodeText("{a}\\Pb")).toBe("{a}\\Pb");
  });
});

describe("the format codes of an MTEXT", () => {
  test("a new line code gives a line end", () => {
    expect(decodeMtext("one\\Ptwo")).toBe("one\ntwo");
  });

  test("a code with an argument is removed to its end mark", () => {
    expect(decodeMtext("\\fArial|b0|i0;big \\H2.5x;tall \\C1;red")).toBe("big tall red");
    expect(decodeMtext("\\A1;\\Q15;\\W0.8;\\T2;\\pi2;x")).toBe("x");
  });

  test("a code with an argument and no end mark removes the rest", () => {
    expect(decodeMtext("a\\fArial")).toBe("a");
  });

  test("a switch code is removed, and the text after it stays", () => {
    expect(decodeMtext("\\Lunder\\l \\Oover\\o \\Kstrike\\k;")).toBe("under over strike;");
  });

  test("a brace is removed, and an escaped character stays", () => {
    expect(decodeMtext("{\\fArial;a}{b}")).toBe("ab");
    expect(decodeMtext("\\{a\\} \\\\ b")).toBe("{a} \\ b");
  });

  test("a stacked part keeps its text", () => {
    expect(decodeMtext("\\S1^2;x")).toBe("1/2x");
    expect(decodeMtext("\\S3#4;")).toBe("3/4");
    expect(decodeMtext("\\S+0.1^-0.2")).toBe("+0.1/-0.2");
  });

  test("a hard blank is a no-break space", () => {
    expect(decodeMtext("a\\~b")).toBe("a\u00a0b");
  });

  test("the special codes of a TEXT apply", () => {
    expect(decodeMtext("90%%d \\U+00B5m {%%c}5")).toBe("90\u00b0 \u00b5m \u00d85");
  });

  test("a backslash at the end stays", () => {
    expect(decodeMtext("a\\")).toBe("a\\");
    expect(decodeMtext("a\\P")).toBe("a\n");
    expect(decodeMtext("\\P")).toBe("\n");
  });

  test("a long text of open codes takes linear time", () => {
    const text = "\\f".repeat(2000) + "{".repeat(96);
    const start = performance.now();
    expect(decodeMtext(text)).toBe("");
    expect(performance.now() - start).toBeLessThan(200);
  });
});
