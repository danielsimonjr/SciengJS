import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { sections } from "./anchors.ts";

const root = "<!-- rule: core -->\n## The model core";
const chapter = (name: string, title = "Chapter") => "<!-- rule: " + name + " -->\n### " + title;

test("each heading of the model core has a unique anchor", () => {
  const path = new URL("../../docs/superpowers/specs/2026-11-01-scieng-engine-design.md", import.meta.url);
  const hashes = sections(readFileSync(path, "utf8"));
  expect(hashes.size).toBeGreaterThan(0);
});

test("section-sha256-1 hashes the UTF-8 bytes with one final LF", () => {
  expect(sections(root).get("core")).toBe("77ab4f042191ac324ae8b1d072dc316610cba938c4749d99543c45a5604ebfb3");
  const source = root + " \t\nα\t\n \n" + chapter("ch-1", "Héllø") + "\n👩‍🎓  \t\n\t\n\n";
  const hashes = sections(source.replaceAll("\n", "\r\n"));
  expect(hashes.get("core")).toBe("10aa72a1665dea8d9a52b097c1543d96d87fa34e079f75bb96460fb20d9eac0a");
  expect(hashes.get("ch-1")).toBe("7497e88a67049ea64b4b16e6e45af312028d3f21e841f90e6c9b3f23687c8730");
});

test("anchor names, siblings and text outside the core do not enter a section hash", () => {
  const one = root + "\n" + chapter("one") + "\ntext";
  const child = "\n<!-- rule: sub -->\n#### Nested\n";
  const hashes = sections(one);
  expect(sections(one.replace("one", "two")).get("core")).toBe(hashes.get("core"));
  expect(sections(one + "\n" + chapter("two")).get("one")).toBe(hashes.get("one"));
  expect(sections(one + child).get("one")).not.toBe(hashes.get("one"));
  expect(sections(one + child).get("core")).not.toBe(hashes.get("core"));
  expect(sections("# Title\n## Earlier\n" + one + "\n## Later\n### Out")).toEqual(hashes);
  expect(sections(one + "\n# End")).toEqual(hashes);
});

test("anchor syntax is exact and heading names must not start with a number", () => {
  expect(() => sections("## The model core")).toThrow();
  expect(() => sections("## Missing core")).toThrow();
  expect(() => sections(root + "\n" + chapter("core"))).toThrow();
  expect(() => sections(root + "\n" + chapter("first", "2. Invalid"))).toThrow();
  for (const name of ["", "UPPER", "a_b", "a b", "a".repeat(65)]) {
    expect(() => sections(root + "\n" + chapter(name))).toThrow();
  }
  const valid = chapter("a".repeat(64));
  expect(sections(root + "\n" + valid).size).toBe(2);
  for (const gap of [" ", "\t", "\n", "\ntext"]) {
    expect(() => sections(root + "\n" + valid.replace("-->", "-->" + gap))).toThrow();
  }
});

test("only ATX headings count, including levels one to six with CommonMark indentation and tabs", () => {
  const other = "\nSetext\n-----\n###nospace\n####### too many\n    ### code\n";
  expect(sections(root + other).size).toBe(1);
  expect(() => sections(root + "\n   ######\tMissing anchor ###")).toThrow();
  expect(() => sections(root + "\n###")).toThrow();
  expect(sections(root + "\n<!-- rule: six -->\n   ######\tSixth").size).toBe(2);
  expect(sections(root + " ###").size).toBe(1);
});

test("fenced headings and anchor lines are text, including shorter fences and mismatched closers", () => {
  for (const mark of ["~~~", "```"]) {
    const body = "\n   " + mark + mark + " example\n" + mark + "\n" + chapter("core") +
      "\n### no anchor\n" + (mark === "~~~" ? "``````" : "~~~~~~") + "\n" + mark.repeat(2) + " text\n# More\n";
    const end = " " + mark.repeat(3) + "  \t\n";
    const source = root + body + end + chapter("after");
    expect(sections(source).size).toBe(2);
    expect(sections(source.replace("rule: core -->\n###", "rule: other -->\n###")).get("core")).not.toBe(sections(source).get("core"));
    expect(sections(root + body).size).toBe(1);
  }
  expect(() => sections(root + "\n```bad`info\n### missing")).toThrow();
});
