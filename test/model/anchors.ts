import { createHash } from "node:crypto";

const ANCHOR = /^<!-- rule: ([a-z0-9-]{1,64}) -->$/;
const ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*)|$)/;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

interface Heading {
  line: number;
  level: number;
  title: string;
  name?: string;
}

// Scan the complete file so a code example before the core cannot start a section.
function headings(lines: string[]): Heading[] {
  const result: Heading[] = [];
  let fence: string | undefined;
  let anchor: string | undefined;
  for (const [line, text] of lines.entries()) {
    const marker = FENCE.exec(text);
    if (fence !== undefined) {
      if (marker && marker[1]!.startsWith(fence) && /^[ \t]*$/.test(marker[2]!)) fence = undefined;
      continue;
    }
    if (marker && (marker[1]![0] === "~" || !marker[2]!.includes("`"))) {
      fence = marker[1]!;
      anchor = undefined;
      continue;
    }
    const atx = ATX.exec(text);
    if (atx) {
      const title = (atx[2] ?? "").replace(/[ \t]+#+[ \t]*$/, "").trim();
      result.push({ line, title, level: atx[1]!.length, name: anchor });
    }
    anchor = ANCHOR.exec(text)?.[1];
  }
  return result;
}

/** Hash each anchored section under The model core with section-sha256-1. Reject a missing or duplicate anchor. */
export function sections(source: string): Map<string, string> {
  const lines = source.replaceAll("\r\n", "\n").split("\n");
  const all = headings(lines);
  const roots = all.filter(h => h.title === "The model core");
  if (roots.length !== 1) throw new Error("Expected one heading for The model core");
  const root = roots[0]!;
  const start = all.indexOf(root);
  const hashes = new Map<string, string>();
  for (let i = start; i < all.length; i++) {
    const head = all[i]!;
    if (i !== start && head.level <= root.level) break;
    if (!head.name) throw new Error("Missing rule anchor at line " + (head.line + 1));
    if (hashes.has(head.name)) throw new Error("Duplicate rule anchor " + head.name);
    if (/^\p{Nd}/u.test(head.title)) throw new Error("Number at the start of heading " + head.title);

    // Remove an anchor only if it introduces a heading. A comment in a code example stays in the text.
    const body: string[] = [];
    let cursor = head.line;
    for (let j = i + 1; ; j++) {
      const next = all[j];
      const end = next === undefined ? lines.length : next.line - (next.name ? 1 : 0);
      for (; cursor < end; cursor++) body.push(lines[cursor]!.replace(/[ \t]+$/, ""));
      if (!next || next.level <= head.level) break;
      cursor = next.line;
    }
    while (body.at(-1) === "") body.pop();
    hashes.set(head.name, createHash("sha256").update(body.join("\n") + "\n", "utf8").digest("hex"));
  }
  return hashes;
}
