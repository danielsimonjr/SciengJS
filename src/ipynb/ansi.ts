import { count } from "../scan-work.ts";

const BEL = 7;
const TAB = 9;
const LF = 10;
const CR = 13;
const ESC = 27;
/** The one-character forms of the control sequence introducer and of the string terminator. */
const C1_CSI = 0x9b;
const C1_ST = 0x9c;

/** The characters after ESC that start a string sequence: `]` (OSC), `P` (DCS), `X` (SOS), `^` (PM) and `_` (APC). */
const STRING_STARTS: readonly number[] = [0x5d, 0x50, 0x58, 0x5e, 0x5f];

/** The position of the last character of a control sequence whose parameters start at `from`. A sequence with no final character ends before the bad character. */
function controlEnd(text: string, from: number): number {
  let at = from;
  while (text.charCodeAt(at) >= 0x30 && text.charCodeAt(at) <= 0x3f) at += 1;
  while (text.charCodeAt(at) >= 0x20 && text.charCodeAt(at) <= 0x2f) at += 1;
  const final = text.charCodeAt(at);
  count(at - from + 1);
  return final >= 0x40 && final <= 0x7e ? at : at - 1;
}

/** The position of the last character of a string sequence whose text starts at `from`. BEL, ESC backslash and U+009C end it. A line feed or the end of the text ends it also, and the line feed stays. */
function stringEnd(text: string, from: number): number {
  let at = from;
  for (; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    if (code === BEL || code === C1_ST) break;
    if (code === ESC && text.charCodeAt(at + 1) === 0x5c) {
      at += 1;
      break;
    }
    if (code === LF) {
      at -= 1;
      break;
    }
  }
  count(at - from + 1);
  return Math.min(at, text.length - 1);
}

/** The position of the last character of the escape sequence whose ESC is at `at`. An ESC with no sequence after it ends at the ESC. */
function escapeEnd(text: string, at: number): number {
  const next = text.charCodeAt(at + 1);
  if (next === 0x5b || STRING_STARTS.includes(next)) {
    count(1);
    return next === 0x5b ? controlEnd(text, at + 2) : stringEnd(text, at + 2);
  }
  let end = at + 1;
  while (text.charCodeAt(end) >= 0x20 && text.charCodeAt(end) <= 0x2f) end += 1;
  const final = text.charCodeAt(end);
  count(end - at);
  return final >= 0x30 && final <= 0x7e ? end : end - 1;
}

/**
 * Removes each ANSI escape sequence and each control character from a text of a notebook output. The tab and the line
 * feed stay. A carriage return before a line feed or at the end goes. Any other carriage return removes the text of its
 * line up to that point, as a terminal shows a progress line. The routine goes forward only and reads each character a
 * fixed number of times at most, so the work grows in a line with the length of the text.
 */
export function stripAnsi(text: string): string {
  let out = "";
  let line = "";
  let from = 0;
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    count(1);
    if (code >= 0x20 && code < 0x7f) continue;
    if (code === TAB || code > C1_ST + 3) continue;
    line += text.slice(from, at);
    if (code === LF) {
      out += `${line}\n`;
      line = "";
    } else if (code === CR) {
      const next = text.charCodeAt(at + 1);
      if (next !== LF && at + 1 < text.length) line = "";
    } else if (code === ESC) {
      at = escapeEnd(text, at);
    } else if (code === C1_CSI) {
      at = controlEnd(text, at + 1);
    }
    from = at + 1;
  }
  return out + line + text.slice(from);
}
