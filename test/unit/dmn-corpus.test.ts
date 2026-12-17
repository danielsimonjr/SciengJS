// The DMN corpus: files that the project wrote, one for each namespace version, and one bad file for each rejection.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DMN_NAMESPACES, readDmn } from "../../src/dmn/model.ts";
import { render as renderJson } from "../../src/dmn/backend-json.ts";
import { render as renderMd } from "../../src/dmn/backend-md.ts";
import { renderDmnSvg } from "../../src/dmn/render.ts";
import { STRUCTURE_SCHEMAS } from "../../src/structure/schemas.ts";
import type { WorkerJob } from "../../src/worker/protocol.ts";
import { undeclaredFields, validate, type Schema } from "../support/json-schema.ts";
import { testSettings } from "../support/settings.ts";
import { compareSvg } from "../support/svg-compare.ts";

const CORPUS = fileURLToPath(new URL("../corpus/dmn", import.meta.url));

interface Expected {
  version: string;
  nodes: number;
  requirements: number;
  /** The number of decisions with a decision table. */
  tables: number;
  /** The view that a render with no option draws. */
  view: string;
  /** The warnings of a render with no option. */
  warnings: string[];
  /** The expected file of each other view, with the options of its render. */
  extra?: Record<string, Record<string, unknown>>;
}

const expected = JSON.parse(readFileSync(join(CORPUS, "expected.json"), "utf8")) as Record<string, Expected>;
const sources = readdirSync(CORPUS).filter((file) => file.endsWith(".dmn")).sort();
const read = (file: string): string => readFileSync(join(CORPUS, file), "utf8");

describe("dmn corpus", () => {
  test("each source has an entry in expected.json, and each expected SVG has a source", () => {
    expect(Object.keys(expected).sort()).toEqual(sources);
    const images = readdirSync(CORPUS).filter((file) => file.endsWith(".expected.svg")).sort();
    const wanted = Object.entries(expected).flatMap(([file, entry]) => [file.replace(/\.dmn$/, ".expected.svg"), ...Object.keys(entry.extra ?? {})]);
    expect(images).toEqual(wanted.sort());
  });

  test("the corpus holds a file of each namespace version, and a file of each view", () => {
    const uris = sources.map((file) => /xmlns(?::[a-z]+)?="([^"]*MODEL\/|[^"]*dmn\.xsd)"/.exec(read(file))![1]);
    expect([...new Set(uris)].sort()).toEqual(Object.values(DMN_NAMESPACES).sort());
    expect([...new Set(Object.values(expected).map((entry) => entry.version))].sort()).toEqual(["1.1", "1.2", "1.3"]);
    expect([...new Set(Object.values(expected).map((entry) => entry.view))].sort()).toEqual(["diagram", "table"]);
  });

  for (const [file, want] of Object.entries(expected)) {
    test(`${file}: the model has the hand-written counts`, () => {
      const model = readDmn(read(file));
      expect<Record<string, unknown>>({ version: model.version, nodes: model.nodes.length, requirements: model.requirements.length, tables: model.nodes.filter((node) => node.table !== undefined).length }).toEqual({
        version: want.version,
        nodes: want.nodes,
        requirements: want.requirements,
        tables: want.tables,
      });
    });

    test(`${file}: the SVG of the default view matches its expected file`, async () => {
      const result = await renderDmnSvg(read(file));
      expect<string>(result.view).toBe(want.view);
      const cmp = compareSvg(result.svg, read(file.replace(/\.dmn$/, ".expected.svg")));
      if (!cmp.equal) throw new Error(`${file}: ${cmp.diff}`);
      expect(result.warnings).toEqual(want.warnings);
    });

    for (const [image, options] of Object.entries(want.extra ?? {})) {
      test(`${image}: the SVG with ${JSON.stringify(options)} matches its expected file`, async () => {
        const result = await renderDmnSvg(read(file), options);
        const cmp = compareSvg(result.svg, read(image));
        if (!cmp.equal) throw new Error(`${image}: ${cmp.diff}`);
      });
    }
  }

  /** The data outputs of the corpus: the default output of each source, and each extra view with the option decision. */
  const data = Object.entries(expected).flatMap(([file, entry]): [string, string, Record<string, unknown>][] => [
    [file, file.replace(/\.dmn$/, ".expected"), {}],
    ...Object.entries(entry.extra ?? {})
      .filter(([, options]) => typeof options.decision === "string")
      .map(([image, options]): [string, string, Record<string, unknown>] => [file, image.replace(/\.svg$/, ""), options]),
  ]);
  const job = (format: "json" | "md", file: string, options: Record<string, unknown>): WorkerJob["request"] => ({ type: "dmn", format, source: read(file), options, settings: testSettings() });

  test("each expected json file and each expected md file has a source", () => {
    const files = readdirSync(CORPUS).filter((file) => file.endsWith(".expected.json") || file.endsWith(".expected.md")).sort();
    expect(files).toEqual(data.flatMap(([, stem]) => [`${stem}.json`, `${stem}.md`]).sort());
    expect(data.length).toBe(7);
  });

  for (const [file, stem, options] of data) {
    test(`${stem}.json: the json output with ${JSON.stringify(options)} is the expected file, and it agrees with the schema`, async () => {
      const out = await renderJson(job("json", file, options));
      const text = new TextDecoder("utf-8", { fatal: true }).decode(out.bytes);
      expect(text).toBe(read(`${stem}.json`));
      const value = JSON.parse(text) as { nodes: unknown[]; edges: unknown[]; tables: unknown[] };
      expect(validate(STRUCTURE_SCHEMAS.decision as Schema, value)).toEqual([]);
      expect(undeclaredFields(STRUCTURE_SCHEMAS.decision as Schema, value)).toEqual([]);
      const want = expected[file]!;
      expect([value.nodes.length, value.edges.length, value.tables.length]).toEqual([want.nodes, want.requirements, options.decision === undefined ? want.tables : 1]);
      expect(out.warnings).toEqual(want.warnings.filter((warning) => !warning.startsWith("the table cuts")));
    });

    test(`${stem}.md: the md output with ${JSON.stringify(options)} is the expected file`, async () => {
      const out = await renderMd(job("md", file, options));
      const text = new TextDecoder("utf-8", { fatal: true }).decode(out.bytes);
      expect(text).toBe(read(`${stem}.md`));
      expect(text.split("\n").filter((line) => line.startsWith("## ") && line !== "## Requirements").length).toBe(options.decision === undefined ? expected[file]!.tables : 1);
      expect(out.warnings).toEqual(expected[file]!.warnings.filter((warning) => !warning.startsWith("the table cuts")));
    });
  }

  test("the data outputs of the corpus hold each expression as the file has it, and no markup of a cell", () => {
    expect(read("discount.expected.json")).toContain('"1 + 1"');
    expect(read("discount.expected.md")).toContain("| 1 + 1 |");
    expect(read("discount.expected.md")).toContain("Hit policy: COLLECT (SUM)");
    expect(read("routing.expected.json")).toContain('"\\"<script>alert(1)</script>\\""');
    expect(read("routing.expected.md")).toContain('"\\<script>alert(1)\\</script>"');
    expect(read("routing.expected.md")).not.toMatch(/(^|[^\\])<[a-z/]/m);
    expect(read("routing.expected.md")).toContain("| first line second line |");
    expect(read("loan.expected.json")).toContain('"typeRef": "number"');
  });

  test("the tables of the corpus show each expression as the file has it", async () => {
    const discount = (await renderDmnSvg(read("discount.dmn"))).svg;
    expect(discount).toContain(">1 + 1</text>");
    expect(discount).toContain(">C+</text>");
    expect(discount).toContain(">not(&quot;private&quot;)</text>");
    const routing = (await renderDmnSvg(read("routing.dmn"))).svg;
    expect(routing).toContain(">&quot;&lt;script&gt;alert(1)&lt;/script&gt;&quot;</text>");
    expect(routing).not.toContain("<script");
    expect(routing).toContain(">Support queue &lt;v2&gt;</text>");
  });
});

describe("dmn corpus: bad files", () => {
  const dir = join(CORPUS, "bad");
  const bad = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Record<string, { code: string; line: number; column?: number }>;

  test("each bad source has an expected error", () => {
    expect(Object.keys(bad).sort()).toEqual(readdirSync(dir).filter((file) => file.endsWith(".dmn")).sort());
  });

  for (const [file, want] of Object.entries(bad)) {
    test(`${file} rejects with ${want.code} on line ${want.line}`, () => {
      let caught: { code?: string; line?: number; column?: number } = {};
      try {
        readDmn(readFileSync(join(dir, file), "utf8"));
      } catch (error) {
        caught = error as typeof caught;
      }
      expect({ code: caught.code, line: caught.line, column: caught.column }).toEqual({ code: want.code, line: want.line, column: want.column });
    });
  }
});
