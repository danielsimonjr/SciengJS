// The ANSI remover of the notebook stage (issue 230): each escape sequence goes, the text stays, and the scan is linear.
import { describe, expect, test } from "bun:test";
import { stripAnsi } from "../../src/ipynb/ansi.ts";
import { scanWork } from "../../src/scan-work.ts";

const ESC = "\u001b";

describe("stripAnsi", () => {
  test("a text with no control character stays as it is", () => {
    expect(stripAnsi("plain text\twith a tab\nand a line\n")).toBe("plain text\twith a tab\nand a line\n");
    expect(stripAnsi("")).toBe("");
    expect(stripAnsi("é ~ @ [0m")).toBe("é ~ @ [0m");
  });

  test("a colour sequence goes and the text around it stays", () => {
    expect(stripAnsi(`${ESC}[0;31mValueError${ESC}[0m: bad`)).toBe("ValueError: bad");
    expect(stripAnsi(`a${ESC}[mb`)).toBe("ab");
    expect(stripAnsi(`a${ESC}[38;5;196mb${ESC}[1;4mc`)).toBe("abc");
  });

  test("a control sequence takes parameter characters, then intermediate characters, then one final character", () => {
    expect(stripAnsi(`a${ESC}[?25lb`)).toBe("ab");
    expect(stripAnsi(`a${ESC}[0:<=>?9;Kb`)).toBe("ab");
    expect(stripAnsi(`a${ESC}[1 qb`)).toBe("ab");
    expect(stripAnsi(`a${ESC}[ /@b`)).toBe("ab");
    expect(stripAnsi(`a${ESC}[@b`)).toBe("ab");
    expect(stripAnsi(`a${ESC}[~b`)).toBe("ab");
    expect(stripAnsi(`a${ESC}[2Jmm`)).toBe("amm");
  });

  test("a parameter character after an intermediate character ends the sequence, and that character stays", () => {
    expect(stripAnsi(`a${ESC}[1 2mb`)).toBe("a2mb");
  });

  test("a control sequence with no final character goes up to the bad character", () => {
    expect(stripAnsi(`a${ESC}[31`)).toBe("a");
    expect(stripAnsi(`a${ESC}[`)).toBe("a");
    expect(stripAnsi(`a${ESC}[31\nb`)).toBe("a\nb");
    expect(stripAnsi(`a${ESC}[31\u00e9b`)).toBe("a\u00e9b");
    expect(stripAnsi(`a${ESC}[3${ESC}[0mb`)).toBe("ab");
  });

  test("the one-character control sequence introducer U+009B starts a control sequence", () => {
    expect(stripAnsi("a\u009b31mb")).toBe("ab");
    expect(stripAnsi("a\u009b")).toBe("a");
    expect(stripAnsi("a\u009bmb")).toBe("ab");
  });

  test("a string sequence goes up to BEL or to ESC backslash", () => {
    expect(stripAnsi(`a${ESC}]0;title\u0007b`)).toBe("ab");
    expect(stripAnsi(`a${ESC}]8;;http://x.test/${ESC}\\link${ESC}]8;;${ESC}\\b`)).toBe("alinkb");
    expect(stripAnsi(`a${ESC}Pdata${ESC}\\b`)).toBe("ab");
    expect(stripAnsi(`a${ESC}Xdata${ESC}\\b`)).toBe("ab");
    expect(stripAnsi(`a${ESC}^data${ESC}\\b`)).toBe("ab");
    expect(stripAnsi(`a${ESC}_data${ESC}\\b`)).toBe("ab");
    expect(stripAnsi(`a${ESC}]data\u009cb`)).toBe("ab");
    expect(stripAnsi(`a${ESC}]\u0007b`)).toBe("ab");
  });

  test("an ESC inside a string sequence that does not end it is part of the string", () => {
    expect(stripAnsi(`a${ESC}]x${ESC}[y\u0007b`)).toBe("ab");
    expect(stripAnsi(`a${ESC}]x${ESC}`)).toBe("a");
  });

  test("a line feed ends a string sequence with no end mark, and the line feed stays", () => {
    expect(stripAnsi(`a${ESC}]0;title\nnext`)).toBe("a\nnext");
    expect(stripAnsi(`a${ESC}]0;title`)).toBe("a");
    expect(stripAnsi(`a${ESC}]`)).toBe("a");
  });

  test("each other escape sequence goes: ESC, intermediate characters, one final character", () => {
    expect(stripAnsi(`a${ESC}cb`)).toBe("ab");
    expect(stripAnsi(`a${ESC}(Bb`)).toBe("ab");
    expect(stripAnsi(`a${ESC}7b${ESC}8c`)).toBe("abc");
    expect(stripAnsi(`a${ESC}0b`)).toBe("ab");
    expect(stripAnsi(`a${ESC}~b`)).toBe("ab");
    expect(stripAnsi(`a${ESC} /Fb`)).toBe("ab");
    expect(stripAnsi(`a${ESC}#8b`)).toBe("ab");
  });

  test("an ESC with no sequence after it goes alone", () => {
    expect(stripAnsi(`a${ESC}`)).toBe("a");
    expect(stripAnsi(`a${ESC}\nb`)).toBe("a\nb");
    expect(stripAnsi(`a${ESC}\u00e9b`)).toBe("a\u00e9b");
    expect(stripAnsi(`a${ESC}(\nb`)).toBe("a\nb");
    expect(stripAnsi(`a${ESC}${ESC}[0mb`)).toBe("ab");
    expect(stripAnsi(`a${ESC}\u007fb`)).toBe("ab");
  });

  test("each control character other than the tab and the line feed goes", () => {
    expect(stripAnsi("a\u0000b\u0007c\u0008d\u000be\u000cf\u001fg\u007fh")).toBe("abcdefgh");
    expect(stripAnsi("a\u0080b\u009fc\u0085d")).toBe("abcd");
    expect(stripAnsi("a\u00a0b c\u007e")).toBe("a\u00a0b c\u007e");
    expect(stripAnsi("\ta\n")).toBe("\ta\n");
  });

  test("a carriage return before a line feed or at the end goes", () => {
    expect(stripAnsi("a\r\nb\r\n")).toBe("a\nb\n");
    expect(stripAnsi("abc\r")).toBe("abc");
  });

  test("any other carriage return removes the text of its line up to that point", () => {
    expect(stripAnsi("10%\r20%\r100%\ndone")).toBe("100%\ndone");
    expect(stripAnsi("first\nab\rc")).toBe("first\nc");
    expect(stripAnsi(`x${ESC}[1my\rz`)).toBe("z");
    expect(stripAnsi("a\r\rb")).toBe("b");
  });

  test("a traceback line of IPython becomes plain text", () => {
    const line = `${ESC}[0;31m---------------------------------------------------------------------------${ESC}[0m\n${ESC}[0;31mZeroDivisionError${ESC}[0m                         Traceback (most recent call last)`;
    expect(stripAnsi(line)).toBe(`${"-".repeat(75)}\nZeroDivisionError                         Traceback (most recent call last)`);
  });

  test("the work grows in a line with the length of the text", () => {
    const unit = `${ESC}[31mred${ESC}[0m ${ESC}]0;t\u0007 a\rb\n${ESC}[1;2;3;4;5;6;7;8`;
    const work = (copies: number): number => {
      scanWork.characters = 0;
      stripAnsi(unit.repeat(copies));
      return scanWork.characters;
    };
    const small = work(1000);
    const large = work(8000);
    expect(small).toBeGreaterThan(unit.length * 1000 - 1);
    expect(large).toBeLessThanOrEqual(small * 8);
    const open = (copies: number): number => {
      scanWork.characters = 0;
      stripAnsi(`${ESC}[`.repeat(copies) + `${ESC}]`.repeat(copies));
      return scanWork.characters;
    };
    expect(open(8000)).toBeLessThanOrEqual(open(1000) * 8);
    const short = (copies: number): number => {
      scanWork.characters = 0;
      stripAnsi(`${ESC}(B${ESC}c`.repeat(copies));
      return scanWork.characters;
    };
    expect(short(8000)).toBeLessThanOrEqual(short(1000) * 8);
  });
});
