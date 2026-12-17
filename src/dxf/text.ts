/**
 * The text routines of the DXF stage: the special codes of a TEXT and the format codes of an MTEXT. Each routine is one
 * loop that reads each character one time, so its work is linear in the length of the text.
 */

/** The characters of the `%%` codes, by the letter of the code in lower case. A code with an empty text is a switch that shows nothing. */
const PERCENT: Readonly<Record<string, string>> = { d: "\u00b0", p: "\u00b1", c: "\u00d8", "%": "%", u: "", o: "" };
const HEX4 = /^[0-9a-fA-F]{4}$/;
/** The MTEXT codes of one letter with no argument: the switches of the underline, the overline and the strike. */
const SWITCHES = "LlOoKk";
const LETTER = /^[A-Za-z]$/;

/** One decoded code: the text that it gives, and the number of the characters of the source that it uses. */
interface Decoded {
  text: string;
  length: number;
}

/** Decodes a `%%` code or a `\U+XXXX` code at one position. The result is undefined when the position holds no such code. */
function specialAt(source: string, at: number): Decoded | undefined {
  if (source[at] === "%" && source[at + 1] === "%") {
    const text = PERCENT[(source[at + 2] ?? "").toLowerCase()];
    return text === undefined ? undefined : { text, length: 3 };
  }
  if (source[at] === "\\" && source[at + 1] === "U" && source[at + 2] === "+") {
    const hex = source.slice(at + 3, at + 7);
    if (HEX4.test(hex)) return { text: String.fromCharCode(Number.parseInt(hex, 16)), length: 7 };
  }
  return undefined;
}

/** Decodes the text of a TEXT: `%%d`, `%%p` and `%%c` give their signs, and `\U+XXXX` gives its character. */
export function decodeText(source: string): string {
  let out = "";
  for (let at = 0; at < source.length; ) {
    const special = specialAt(source, at);
    out += special?.text ?? source[at];
    at += special?.length ?? 1;
  }
  return out;
}

/**
 * Decodes the text of an MTEXT to plain text. `\P` gives a line end. A format code with an argument, for example
 * `\fArial;`, is removed to its `;`. A `{` and a `}` with no `\` before it are removed. A stacked part `\S...;` keeps
 * its text, with `/` for each `^` and `#`. The special codes of a TEXT apply also.
 */
export function decodeMtext(source: string): string {
  let out = "";
  const end = source.length;
  for (let at = 0; at < end; ) {
    const char = source[at] as string;
    const special = specialAt(source, at);
    if (special !== undefined) {
      out += special.text;
      at += special.length;
    } else if (char === "{" || char === "}") {
      at += 1;
    } else if (char !== "\\" || at + 1 >= end) {
      out += char;
      at += 1;
    } else {
      const code = source[at + 1] as string;
      at += 2;
      if (code === "P") out += "\n";
      else if (code === "~") out += "\u00a0";
      else if (code === "S") {
        for (; at < end && source[at] !== ";"; at += 1) out += source[at] === "^" || source[at] === "#" ? "/" : source[at];
        at += 1;
      } else if (LETTER.test(code)) {
        if (!SWITCHES.includes(code)) {
          const stop = source.indexOf(";", at);
          at = stop === -1 ? end : stop + 1;
        }
      } else out += code;
    }
  }
  return out;
}
