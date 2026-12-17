// The dmn to md pair: the escape of a text, the document of a file, its option and its limits.
import { describe, expect, test } from "bun:test";
import { render as renderMd } from "../../src/dmn/backend-md.ts";
import { dmnMarkdownOutput, escapeDmnMarkdown, writeDmnMarkdown } from "../../src/dmn/md.ts";
import { DMN_NAMESPACES, MAX_DMN_CELL, MAX_DMN_RULES, readDmn } from "../../src/dmn/model.ts";
import { OPTION_TABLE } from "../../src/options.ts";
import { findPair } from "../../src/pairs.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { rejectionOf } from "../support/rejections.ts";
import { testSettings } from "../support/settings.ts";
import { renderIsolated } from "../support/test-registry.ts";

const NS = DMN_NAMESPACES["1.3"];
const NONE = { allowNetwork: "none" } as const;
const file = (body: string, extra = ""): string => `<definitions xmlns="${NS}"${extra}>${body}</definitions>`;
const table = (inner: string, attributes = "", decision = ` id="d" name="D"`): string => file(`<decision${decision}><decisionTable${attributes}>${inner}</decisionTable></decision>`);
const job = (source: string, options: Record<string, unknown> = {}, maxMemoryMb = 2048): WorkerJob["request"] => ({
  type: "dmn",
  format: "md",
  source,
  options,
  settings: testSettings({ maxMemoryMb }),
});
const text = (bytes: Uint8Array): string => new TextDecoder("utf-8", { fatal: true }).decode(bytes);
const md = (source: string, decision?: string): string => {
  const model = readDmn(source);
  return writeDmnMarkdown(model, decision === undefined ? undefined : model.nodes.find((node) => node.id === decision));
};

const SOURCE = file(
  `<inputData id="in" name="Order"/><knowledgeSource id="law" name="Law"/><businessKnowledgeModel id="bkm" name="Score model"/>` +
    `<decision id="risk" name="Risk"><informationRequirement><requiredInput href="#in"/></informationRequirement>` +
    `<knowledgeRequirement><requiredKnowledge href="#bkm"/></knowledgeRequirement><authorityRequirement><requiredAuthority href="#law"/></authorityRequirement>` +
    `<decisionTable hitPolicy="COLLECT" aggregation="SUM"><input label="Amount"><inputExpression typeRef="number"><text>order.amount</text></inputExpression></input><input/>` +
    `<output label="Points" name="points" typeRef="integer"/><output/><annotation name="Why"/><annotation/>` +
    `<rule><inputEntry><text>&gt; 100</text></inputEntry><inputEntry/><outputEntry><text>1 + 1</text></outputEntry><outputEntry><text/></outputEntry><annotationEntry><text>large</text></annotationEntry></rule>` +
    `<rule><inputEntry><text>-</text></inputEntry><inputEntry><text>x</text></inputEntry><outputEntry><text>0</text></outputEntry><outputEntry><text>"a"</text></outputEntry>` +
    `<annotationEntry/><annotationEntry><text>n</text></annotationEntry></rule></decisionTable></decision>` +
    `<decision name="Loose"><authorityRequirement><requiredAuthority href="#law"/></authorityRequirement></decision>` +
    `<decision id="approval" name="Approval"><informationRequirement><requiredDecision href="#risk"/></informationRequirement>` +
    `<decisionTable><output name="ok"/><rule><outputEntry><text>true</text></outputEntry></rule></decisionTable></decision>`,
  ` name="Loan"`,
);

const RISK = [
  "## Risk",
  "",
  "Hit policy: COLLECT (SUM)",
  "",
  "| # | in: Amount (order.amount) | in | out: Points (points) | out | note: Why | note |",
  "|---|---|---|---|---|---|---|",
  "| 1 | > 100 | - | 1 + 1 |  | large |  |",
  '| 2 | - | x | 0 | "a" |  | n |',
];
const APPROVAL = ["## Approval", "", "Hit policy: UNIQUE", "", "| # | out: ok |", "|---|---|", "| 1 | true |"];

describe("escapeDmnMarkdown", () => {
  test("a pipe, a backslash and a backtick get a backslash", () => {
    expect(escapeDmnMarkdown("a|b")).toBe("a\\|b");
    expect(escapeDmnMarkdown("a\\b")).toBe("a\\\\b");
    expect(escapeDmnMarkdown("a\\|b")).toBe("a\\\\\\|b");
    expect(escapeDmnMarkdown("`code`")).toBe("\\`code\\`");
    expect(escapeDmnMarkdown("||")).toBe("\\|\\|");
  });

  test("each character that opens markup gets a backslash", () => {
    expect(escapeDmnMarkdown("*a* _b_ [c](d) <e> &amp; ~~f~~ #g")).toBe("\\*a\\* \\_b\\_ \\[c\\](d) \\<e> \\&amp; \\~\\~f\\~\\~ \\#g");
    for (const character of ["\\", "`", "*", "_", "[", "]", "<", "|", "&", "~", "#"]) {
      expect(escapeDmnMarkdown(`x${character}y`)).toBe(`x\\${character}y`);
    }
  });

  test("each other character stays, also a character of another script", () => {
    const plain = `> 100, "gold" (a) {b} = + - . ! ? / : ; ' $ % ^ @ 0 \u6f22\u5b57 \u00e9 \ud83d\ude00`;
    expect(escapeDmnMarkdown(plain)).toBe(plain);
    expect(escapeDmnMarkdown("")).toBe("");
  });

  test("a line end and a tab become one space each", () => {
    expect(escapeDmnMarkdown("a\nb")).toBe("a b");
    expect(escapeDmnMarkdown("a\r\nb")).toBe("a b");
    expect(escapeDmnMarkdown("a\rb")).toBe("a b");
    expect(escapeDmnMarkdown("a\n\nb")).toBe("a  b");
    expect(escapeDmnMarkdown("a\r\rb")).toBe("a  b");
    expect(escapeDmnMarkdown("a\tb")).toBe("a b");
    expect(escapeDmnMarkdown("a\u2028b\u2029c\u0085d\u000be\u000cf")).toBe("a b c d e f");
  });

  test("the spaces at the start and at the end go away, and the spaces in the middle stay", () => {
    expect(escapeDmnMarkdown("  a  b  ")).toBe("a  b");
    expect(escapeDmnMarkdown("\n a \n")).toBe("a");
    expect(escapeDmnMarkdown(" \t\r\n ")).toBe("");
    expect(escapeDmnMarkdown(" | ")).toBe("\\|");
    expect(escapeDmnMarkdown("a\\ ")).toBe("a\\\\");
    // Only the space U+0020 goes away. A no-break space is a character of the text.
    expect(escapeDmnMarkdown(" \u00a0a\u3000 ")).toBe("\u00a0a\u3000");
  });

  test("the result of a text with no line end has no line end and no bare pipe", () => {
    const hard = "x|y\n|z\\|w\\\\|`|<br>|";
    const out = escapeDmnMarkdown(hard);
    expect(out).not.toMatch(/[\r\n]/);
    // Each pipe of the result has an odd number of backslashes before it.
    expect([...out.matchAll(/(\\*)\|/g)].map((match) => match[1]!.length % 2)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(out).toBe("x\\|y \\|z\\\\\\|w\\\\\\\\\\|\\`\\|\\<br>\\|");
  });
});

describe("writeDmnMarkdown", () => {
  test("the document has the heading, each decision table and the requirements", () => {
    expect(md(SOURCE)).toBe(
      [
        "# Loan",
        "",
        ...RISK,
        "",
        ...APPROVAL,
        "",
        "## Requirements",
        "",
        "- decision Risk requires input data Order (information)",
        "- decision Risk requires business knowledge model Score model (knowledge)",
        "- decision Risk requires knowledge source Law (authority)",
        "- decision Loose requires knowledge source Law (authority)",
        "- decision Approval requires decision Risk (information)",
        "",
      ].join("\n"),
    );
  });

  test("with one decision, the document holds that table and the requirements of that decision", () => {
    expect(md(SOURCE, "approval")).toBe(["# Loan", "", ...APPROVAL, "", "## Requirements", "", "- decision Approval requires decision Risk (information)", ""].join("\n"));
    expect(md(SOURCE, "risk").split("\n").filter((line) => line.startsWith("- "))).toEqual([
      "- decision Risk requires input data Order (information)",
      "- decision Risk requires business knowledge model Score model (knowledge)",
      "- decision Risk requires knowledge source Law (authority)",
    ]);
    expect(md(SOURCE, "risk")).not.toContain("Approval");
  });

  test("a file with no name, a decision with no name and a file with no requirement", () => {
    expect(md(file(`<decision><decisionTable><output/></decisionTable></decision>`))).toBe("# Decision model\n\n## (no name)\n\nHit policy: UNIQUE\n\n| # | out |\n|---|---|\n");
    expect(md(file(`<inputData name="Only"/>`, ` name="  "`))).toBe("# Decision model\n");
    expect(md(file(`<inputData name="Only"/>`, ` name="N"`))).toBe("# N\n");
  });

  test("a requirement of a business knowledge model and of a knowledge source names its kind", () => {
    const out = md(file(`<businessKnowledgeModel id="a" name="A"/><businessKnowledgeModel id="b" name="B"><knowledgeRequirement><requiredKnowledge href="#a"/></knowledgeRequirement></businessKnowledgeModel><knowledgeSource id="s" name=""><authorityRequirement><requiredAuthority href="#s"/></authorityRequirement></knowledgeSource><inputData/>`));
    expect(out).toBe("# Decision model\n\n## Requirements\n\n- business knowledge model B requires business knowledge model A (knowledge)\n- knowledge source (no name) requires knowledge source (no name) (authority)\n");
  });

  test("the header of a column: the label, the other text in parentheses when it is different, and the prefix alone", () => {
    const header = (inner: string): string => md(table(inner)).split("\n")[6]!;
    const input = (label: string | undefined, expression: string): string => `<input${label === undefined ? "" : ` label="${label}"`}><inputExpression><text>${expression}</text></inputExpression></input>`;
    expect(header(`${input("Age", "age")}${input("same", "same")}${input(undefined, "only.expression")}${input("Only label", "")}<input/><output/>`)).toBe(
      "| # | in: Age (age) | in: same | in: only.expression | in: Only label | in | out |",
    );
    expect(header(`<output label="Rate" name="rate"/><output label="same" name="same"/><output name="name"/><output label="Label"/><output/>`)).toBe(
      "| # | out: Rate (rate) | out: same | out: name | out: Label | out |",
    );
    expect(header(`<output/><annotation name="Why"/><annotation/>`)).toBe("| # | out | note: Why | note |");
  });

  test("each hit policy shows its name, and an aggregation only for COLLECT", () => {
    const policy = (attributes: string): string => md(table(`<output/>`, attributes)).split("\n")[4]!;
    expect(policy("")).toBe("Hit policy: UNIQUE");
    expect(policy(` hitPolicy="RULE ORDER"`)).toBe("Hit policy: RULE ORDER");
    expect(policy(` hitPolicy="COLLECT"`)).toBe("Hit policy: COLLECT");
    expect(policy(` hitPolicy="COLLECT" aggregation="COUNT"`)).toBe("Hit policy: COLLECT (COUNT)");
    expect(policy(` hitPolicy="FIRST" aggregation="MAX"`)).toBe("Hit policy: FIRST");
  });

  test("a FEEL expression is text: the document never holds its value", () => {
    const out = md(table(`<input><inputExpression><text>2 * 21</text></inputExpression></input><output name="r"/><rule><inputEntry><text>1 + 1</text></inputEntry><outputEntry><text>sum([1,2,3])</text></outputEntry></rule>`));
    expect(out).toContain("| # | in: 2 \\* 21 | out: r |\n|---|---|---|\n| 1 | 1 + 1 | sum(\\[1,2,3\\]) |\n");
    expect(out).not.toContain("| 2 |");
    expect(out).not.toContain("42");
    expect(out).not.toContain("| 6 |");
  });

  test("a text of the file cannot divide a cell, end a row, open code or write an element", () => {
    const source = table(
      `<input label="a|b"><inputExpression><text>x\ny</text></inputExpression></input><output label="&lt;b&gt;bold&lt;/b&gt;" name="\`n\`"/><annotation name="[l](http://x.example)"/>` +
        `<rule><inputEntry><text>"a" | "b"\n| c |</text></inputEntry><outputEntry><text>&lt;script&gt;alert(1)&lt;/script&gt;</text></outputEntry><annotationEntry><text>\\| end \\</text></annotationEntry></rule>`,
      "",
      ` id="d" name="# D | &lt;i&gt;\n- item"`,
    );
    const lines = md(source).split("\n");
    expect(lines).toEqual([
      "# Decision model",
      "",
      "## \\# D \\| \\<i> - item",
      "",
      "Hit policy: UNIQUE",
      "",
      "| # | in: a\\|b (x y) | out: \\<b>bold\\</b> (\\`n\\`) | note: \\[l\\](http://x.example) |",
      "|---|---|---|---|",
      '| 1 | "a" \\| "b" \\| c \\| | \\<script>alert(1)\\</script> | \\\\\\| end \\\\ |',
      "",
    ]);
    // Each row of the table has the same number of cell dividers: a pipe with no backslash before it.
    const dividers = lines.slice(6, 9).map((line) => line.replace(/\\[\\|]/g, "").split("|").length - 1);
    expect(dividers).toEqual([5, 5, 5]);
  });

  test("the name of the definitions and the names of a requirement go through the escape", () => {
    const out = md(file(`<inputData id="i" name="a|b\n&lt;u&gt;"/><decision id="d" name="*D*"><informationRequirement><requiredInput href="#i"/></informationRequirement></decision>`, ` name=" My _model_\n# two "`));
    expect(out).toBe("# My \\_model\\_ \\# two\n\n## Requirements\n\n- decision \\*D\\* requires input data a\\|b \\<u> (information)\n");
  });
});

describe("dmn to md", () => {
  test("the backend gives the document as UTF-8 text, with the warnings of the mapper", async () => {
    const out = await renderMd(job(SOURCE));
    expect(text(out.bytes)).toBe(md(SOURCE));
    expect(out.warnings).toEqual([]);
    const other = await renderMd(job(table(`<output label="\u6f22\u5b57"/>`, ` preferredOrientation="Rule-as-Column"`)));
    expect(text(other.bytes)).toContain("| # | out: \u6f22\u5b57 |");
    expect(other.warnings).toEqual(["line 1: the engine draws each rule as a row, not as Rule-as-Column"]);
  });

  test("the option decision gives the table of that decision", async () => {
    expect(text((await renderMd(job(SOURCE, { decision: "approval" }))).bytes)).toBe(md(SOURCE, "approval"));
    expect(text((await renderMd(job(SOURCE, { decision: undefined }))).bytes)).toBe(md(SOURCE));
  });

  test("a bad option rejects with E_INPUT, before the source is read", async () => {
    const bad = "<not xml";
    const of = async (options: Record<string, unknown>, source = bad): Promise<[string | undefined, string]> => {
      const error = await rejectionOf(renderMd(job(source, options)));
      return [error.code, error.message];
    };
    expect(await of({ view: "table" })).toEqual(["E_INPUT", "dmn to md takes no option view"]);
    expect(await of({ decision: "" })).toEqual(["E_INPUT", "option decision must be the id of a decision, as a text of 1 to 256 characters"]);
    expect((await of({ decision: 1 }))[0]).toBe("E_INPUT");
    expect(await of({ decision: "nothing" }, SOURCE)).toEqual(["E_INPUT", `the option decision names no decision of the file: "nothing"`]);
    const loose = SOURCE.replace(`<decision name="Loose">`, `<decision id="loose">`);
    expect(await of({ decision: "loose" }, loose)).toEqual(["E_INPUT", `the decision "loose" has no decision table`]);
  });

  test("a source that rejects for svg rejects with the same error, and the limits of a table apply", async () => {
    const error = await rejectionOf(renderMd(job(file(`\n<decision id="d"><informationRequirement><requiredInput href="#x"/></informationRequirement></decision>`))));
    expect([error.code, error.message, error.line]).toEqual(["E_INPUT", `line 2: the href "#x" of the requiredInput names no element of the file`, 2]);
    expect((await rejectionOf(renderMd({ ...job(""), source: new Uint8Array([1]) }))).code).toBe("E_INPUT");
    const rule = `<rule><outputEntry><text>1</text></outputEntry></rule>`;
    const full = text((await renderMd(job(table(`<output name="r"/>${rule.repeat(MAX_DMN_RULES)}`)))).bytes);
    expect(full).toContain(`\n| ${MAX_DMN_RULES} | 1 |\n`);
    expect((await rejectionOf(renderMd(job(table(`<output name="r"/>${rule.repeat(MAX_DMN_RULES + 1)}`))))).code).toBe("E_LIMIT");
    expect((await rejectionOf(renderMd(job(table(`<output name="r"/>${rule.replace("1", "x".repeat(MAX_DMN_CELL + 1))}`))))).code).toBe("E_LIMIT");
  });

  test("the XML reader rejects a character that XML forbids, and the output has the forbidden-character rule as a second control", async () => {
    expect((await rejectionOf(renderMd(job(table(`<output name="a\uFFFEb"/>`))))).message).toBe("line 1: the character U+FFFE is not permitted in XML 1.0");
    // A document that no source gives: the rule changes each forbidden character and gives the warning once.
    const out = dmnMarkdownOutput("| a\uFFFEb | x\uFFFFy\uD800 |\n", ["line 1: w"], 1);
    expect(text(out.bytes)).toBe("| a\uFFFDb | x\uFFFDy\uFFFD |\n");
    expect(out.warnings).toEqual(["line 1: w", "each character outside the XML 1.0 range is shown as U+FFFD"]);
    const plain = dmnMarkdownOutput("# a\tb\r\n\u6f22 \ud83d\ude00\n", ["line 1: w"], 1);
    expect(text(plain.bytes)).toBe("# a\tb\r\n\u6f22 \ud83d\ude00\n");
    expect(plain.warnings).toEqual(["line 1: w"]);
  });

  test("the limit counts the bytes after the forbidden-character rule", () => {
    // A lone surrogate is 1 UTF-16 unit, and U+FFFD is 3 bytes of UTF-8.
    expect(dmnMarkdownOutput("\uD800", [], 3 / 1048576).bytes.length).toBe(3);
    expect(() => dmnMarkdownOutput("\uD800", [], 2 / 1048576)).toThrow("the md output needs 3 bytes; the limit of maxMemoryMb is 2 bytes");
    expect(dmnMarkdownOutput("", [], 0).bytes.length).toBe(0);
    // U+0001 is 1 byte before the rule and 3 bytes after it. A part of a byte does not count.
    expect(() => dmnMarkdownOutput("\u0001", [], 2 / 1048576)).toThrow("the md output needs 3 bytes; the limit of maxMemoryMb is 2 bytes");
    expect(() => dmnMarkdownOutput("abc", [], 2.5 / 1048576)).toThrow("the md output needs 3 bytes; the limit of maxMemoryMb is 2 bytes");
  });

  test("an output over maxMemoryMb, in UTF-8 bytes, rejects with E_LIMIT", async () => {
    const source = table(`<output label="\u6f22\u5b57"/>`);
    const size = (await renderMd(job(source))).bytes.length;
    expect(size).toBeGreaterThan(md(source).length);
    expect((await renderMd(job(source, {}, size / 1048576))).bytes.length).toBe(size);
    const error = await rejectionOf(renderMd(job(source, {}, (size - 1) / 1048576)));
    expect([error.code, error.message]).toEqual(["E_LIMIT", `the md output needs ${size} bytes; the limit of maxMemoryMb is ${size - 1} bytes`]);
  });

  test("the pair is in the tables: the stage dmn, the backend and the option decision only", async () => {
    expect(findPair("dmn", "md")).toEqual({ type: "dmn", format: "md", stage: "dmn" });
    expect(DEFAULT_REGISTRY["dmn:md"]?.backend).toBe("dmn/md");
    expect(Object.keys(OPTION_TABLE["dmn:md"])).toEqual(["decision"]);
    const result = await renderIsolated({ type: "dmn", source: SOURCE, format: "md", options: { decision: "approval" } }, NONE);
    expect(result.mime).toBe("text/markdown; charset=utf-8");
    expect(result.backend).toBe("dmn/md");
    expect(text(result.bytes)).toBe(md(SOURCE, "approval"));
    const view = await rejectionOf(renderIsolated({ type: "dmn", source: SOURCE, format: "md", options: { view: "table" } as never }, NONE));
    expect(view.code).toBe("E_INPUT");
  });
});
