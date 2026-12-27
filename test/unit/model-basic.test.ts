import { expect, test } from "bun:test";
import {
  INPUT_TYPES, OUTPUT_FORMATS, MODEL_BASIC_FORMATS, modelBasicRoutes,
  packSourceFile, render, renderAll, unpackSourceFile,
} from "../../src/index.ts";
import { findPair } from "../../src/pairs.ts";

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

test("both model representations share one complete table of basic outputs", () => {
  expect(MODEL_BASIC_FORMATS).toEqual(["svg", "png", "webp", "jpeg", "pdf", "html", "json"]);
  const kinds = new Set([...INPUT_TYPES, ...OUTPUT_FORMATS]);
  kinds.delete("scng");
  kinds.delete("model");
  const rows = modelBasicRoutes();
  expect(rows.length).toBe(455);
  expect(rows.filter(row => row.via === "native")).toHaveLength(321);
  for (const type of kinds) {
    const routes = rows.filter(row => row.type === type);
    expect(routes.map(row => row.format)).toEqual([...MODEL_BASIC_FORMATS]);
  }
  for (const type of INPUT_TYPES) {
    for (const row of rows.filter(row => row.type === type)) {
      expect(row.via === "native").toBe(!!findPair(type, row.format));
    }
  }
});

for (const type of ["scng", "model"] as const) {
  test(type + " embeds the graph in an independent page without changing direct DOT", async () => {
    const dot = "digraph { stages -> outputs }";
    await expect(render({ type: "dot", source: dot, format: "html" })).rejects.toMatchObject({ code: "E_UNSUPPORTED" });
    const source = (await render({ type: "dot", source: dot, format: type })).bytes;
    const page = await render({ type, source, format: "html" });
    expect(page.mime).toContain("text/html");
    expect(text(page.bytes)).toContain("Content-Security-Policy");
    expect(text(page.bytes)).not.toContain("<script");
    const req = { type, source, format: "html" } as const;
    await expect(render({ ...req, options: { scale: 2 } })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(render(req, { maxSourceBytes: 2 })).rejects.toMatchObject({ code: "E_LIMIT", limit: "maxSourceBytes" });
  });

  test(type + " preserves the original data and its kind in source records", async () => {
    for (const source of ["\ufeffx^2 + π", new TextEncoder().encode("\ufeffx^2 + π"), Uint8Array.of(0, 255, 18, 0)]) {
      const name = typeof source !== "string" && !source[0] ? "glb" : "math";
      const stored = packSourceFile(name, source, type);
      const result = await render({ type, source: stored.bytes, format: "json" });
      const record = JSON.parse(text(result.bytes));
      const raw = Buffer.from(source);
      expect(record).toEqual({
        schema: "source-file", version: 1, source: name, bytes: raw.length,
        encoding: typeof source === "string" ? "utf8" : "base64",
        data: typeof source === "string" ? source : raw.toString("base64"),
      });
      expect(result.warnings.join(" ")).toContain("source record");
    }
  });

  test(type + " keeps JSON literals and escapes the data in an outline", async () => {
    const data = '{"<script>":12345678901234567890,"large":1e400,"__proto__":null}';
    const source = packSourceFile("json", "\ufeff" + data, type).bytes;
    const [a, b] = await renderAll([{ type, source, format: "json" }, { type, source, format: "svg" }]);
    if (!a.ok) throw a.error;
    if (!b.ok) throw b.error;
    expect(text(a.result.bytes)).toBe(data);
    const svg = text(b.result.bytes);
    expect(svg).toContain("12345678901234567890");
    expect(svg).toContain("1e400");
    expect(svg).toContain("__proto__");
    expect(svg).toContain("&lt;script");
    expect(svg).not.toContain("<script");
    const invalid = packSourceFile("json", "not JSON", type);
    await expect(render({ type, source: invalid.bytes, format: "json" })).rejects.toMatchObject({ code: "E_INPUT" });
  });

  test(type + " uses Markdown for md and reports the source for browser diagrams without structure", async () => {
    const md = packSourceFile("md", "# Sample", type);
    const page = await render({ type, source: md.bytes, format: "html" });
    expect(text(page.bytes)).toContain("Sample");
    const diagram = "flowchart TD\nA --> B";
    const source = packSourceFile("mermaid", diagram, type).bytes;
    const out = await render({ type, source, format: "json" });
    expect(JSON.parse(text(out.bytes)).data).toBe(diagram);
    expect(unpackSourceFile(type === "scng" ? "x.scng" : "x.scng.json", source).source).toBe(diagram);
  });
}

test("a long JSON table reports its row limit and keeps the original JSON available", async () => {
  const data = JSON.stringify(Array.from({ length: 205 }, (_, i) => "entry" + i));
  const source = packSourceFile("json", data).bytes;
  const view = await render({ type: "scng", source, format: "svg" });
  expect(view.warnings).toContain("The JSON preview shows only the first 200 rows.");
  expect(text(view.bytes)).toContain("entry198");
  expect(text(view.bytes)).not.toContain("entry199");
  expect(text((await render({ type: "scng", source, format: "json" })).bytes)).toBe(data);
});
