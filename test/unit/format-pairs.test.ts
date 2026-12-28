import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { capabilitiesWithRegistry } from "../../src/core.ts";
import { check, INPUT_TYPES, OUTPUT_FORMATS, render, STRUCTURE_SCHEMAS } from "../../src/index.ts";
import { parseLean } from "../../src/lean/index.ts";
import { readMathml } from "../../src/math/mathml.ts";
import { readMdz } from "../../src/mdz/archive.ts";
import type { CadMesh } from "../../src/mesh/read.ts";
import { read3mf } from "../../src/mesh/read-3mf.ts";
import { readStl } from "../../src/mesh/read-stl.ts";
import { readUsda } from "../../src/mesh/usda-mesh.ts";
import { readUsdz } from "../../src/mesh/usdz-read.ts";
import { convertModelFile, MODEL_FILE_FORMATS, readModelFile } from "../../src/model/index.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { parseYaml } from "../../src/yaml/index.ts";
import { makeAssetsFolder, makeScratch, realFiles, removeScratch } from "../support/assets-fixture.ts";
import { validate } from "../support/json-schema.ts";
import { dxfPolylines, glbSummary } from "../support/mesh-summary.ts";
import { countOpaquePixels, decodePng } from "../support/png-decode.ts";
import { sections } from "../support/prc-reader.ts";
import { invariantFaults } from "../support/svg-invariant.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const scratch = makeScratch("scieng-outline-");
const assetsUrl = makeAssetsFolder(scratch, "assets", realFiles());
afterAll(() => removeScratch(scratch));
const decode = (bytes: Uint8Array) => new TextDecoder("utf-8", { fatal: true }).decode(bytes);
const triangleCount = (meshes: CadMesh[]) => meshes.reduce((count, mesh) => count + mesh.indices.length / 3, 0);
const inputs = ["lean", "yaml"] as const;
const meshMime = {
  glb: "model/gltf-binary", stl: "model/stl", "3mf": "model/3mf", usda: "model/vnd.usda",
  usdz: "model/vnd.usdz+zip", u3d: "model/u3d", prc: "model/prc", dxf: "image/vnd.dxf",
};
const browser = ["webp", "jpeg", "pdf", "pdf3d"];

test("both document inputs expose every format and require a browser only for the four browser outputs", async () => {
  expect(INPUT_TYPES).toHaveLength(56);
  expect(OUTPUT_FORMATS).toHaveLength(23);
  const caps = await capabilitiesWithRegistry({}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  for (const type of inputs) {
    const pairs = caps.filter(cap => cap.type === type);
    expect(pairs.map(cap => cap.format).sort()).toEqual([...OUTPUT_FORMATS].sort());
    for (const { stage, ready, format } of pairs) {
      const needsBrowser = browser.includes(format);
      expect(stage).toBe(needsBrowser ? "browser" : Object.hasOwn(meshMime, format) ? "mesh" : "outline");
      expect(ready).toBe(!needsBrowser);
    }
  }
});

for (const type of inputs) {
  const sample = (suffix: string) => readFileSync(new URL(`../corpus/${type}/sample.${suffix}`, import.meta.url), "utf8");
  const source = sample(type);
  const rows = type === "lean" ? 3 : 14;
  const label = type === "lean" ? "Demo.succOf_zero" : "T-07";
  const expected = {
    schema: type, version: 1, source: type,
    ...(type === "lean" ? parseLean(source) : { value: parseYaml(source) }),
  };

  describe(type + " document outputs", () => {
    test("the source passes check and its public JSON matches the schema", async () => {
      expect((await check({ type, source })).diagnostics).toEqual([]);
      const out = await render({ type, source, format: "json" });
      expect(out.mime).toBe("application/json");
      const data = JSON.parse(decode(out.bytes));
      expect(data).toEqual(expected);
      const schema = STRUCTURE_SCHEMAS[type];
      expect(validate(schema, data)).toEqual([]);
      expect(validate(schema, { ...data, source: "other" })).not.toEqual([]);
      expect(validate(schema, { ...data, unknown: true })).not.toEqual([]);
      const invalid = type === "lean" ? { ...data, declarations: [{ kind: "def", name: "x", line: 0 }] } : { ...data };
      if (type === "yaml") delete invalid.value;
      expect(validate(schema, invalid)).not.toEqual([]);
    });

    test("both model representations keep the original text and structure through transcoding", async () => {
      const editable = await render({ type, source, format: "model" });
      const binary = await render({ type, source, format: "scng" });
      expect(editable.mime).toBe(MODEL_FILE_FORMATS.model.mime);
      expect(binary.mime).toBe(MODEL_FILE_FORMATS.scng.mime);
      const textName = type + ".scng.json";
      const binaryName = type + ".scng";
      const { model, warnings } = readModelFile(textName, editable.bytes);
      expect(warnings).toEqual([]);
      expect(model.root.type).toBe("doc:document");
      expect(model.root.children).toHaveLength(2);
      const [original, structure] = model.root.children!;
      expect(original).toMatchObject({ type: "doc:code", props: { language: type, text: source } });
      expect(structure).toMatchObject({ type: "doc:code", props: { language: "json" } });
      expect(JSON.parse(String(structure!.props?.text))).toEqual(expected);
      expect(readModelFile(binaryName, binary.bytes).model).toEqual(model);
      const packed = convertModelFile(textName, editable.bytes, "scng");
      expect(readModelFile(binaryName, packed.bytes).model).toEqual(model);
      const unpacked = convertModelFile(binaryName, binary.bytes, "model");
      expect(readModelFile(textName, unpacked.bytes).model).toEqual(model);
    });

    test("the native and translated documents round trip", async () => {
      const lean = await render({ type, source, format: "lean" });
      const yaml = await render({ type, source, format: "yaml" });
      expect(lean.mime).toBe("text/plain; charset=utf-8");
      expect(yaml.mime).toBe("application/yaml");
      if (type === "lean") {
        expect(decode(lean.bytes)).toBe(source);
        const document: unknown = parseYaml(decode(yaml.bytes));
        expect(document).toEqual({ sciengLean: 1, sourceText: source, ...parseLean(source) });
        const back = await render({ type: "yaml", source: decode(yaml.bytes), format: "lean" });
        expect(decode(back.bytes)).toBe(source);
        expect(back.warnings.join(" ")).toContain("Review it before running Lean");
      } else {
        expect(parseYaml(decode(yaml.bytes))).toEqual(parseYaml(source));
        expect(decode(lean.bytes)).toContain("Lean.Json.parse");
        const back = await render({ type: "lean", source: decode(lean.bytes), format: "yaml" });
        expect(parseYaml(decode(back.bytes))).toEqual(parseYaml(source));
      }
    });

    test("the SVG matches the approved drawing and the PNG has visible content", async () => {
      const svg = await render({ type, source, format: "svg" });
      expect(svg.mime).toBe("image/svg+xml");
      const text = decode(svg.bytes);
      expect(invariantFaults(text)).toEqual([]);
      expect(text).toContain(label);
      expect(text.trimEnd()).toBe(sample("expected.svg").trimEnd());
      const png = await render({ type, source, format: "png", options: { scale: 0.5 } }, { assetsUrl });
      expect(png.mime).toBe("image/png");
      const image = decodePng(png.bytes);
      expect(image.width).toBe(Number(/<svg[^>]* width="(\d+)"/.exec(text)![1]) / 2);
      expect(countOpaquePixels(image)).toBeGreaterThan(0);
    });

    test("the source is available in HTML, Markdown and MDZ and the MathML table has one row per outline item", async () => {
      const html = await render({ type, source, format: "html" });
      expect(html.mime).toBe("text/html; charset=utf-8");
      expect(decode(html.bytes)).toContain("<pre><code>" + source + "</code></pre>");
      const md = await render({ type, source, format: "md" });
      expect(md.mime).toBe("text/markdown; charset=utf-8");
      const archive = await render({ type, source, format: "mdz" });
      expect(archive.mime).toBe("application/vnd.mdz-container+zip");
      expect(readMdz(archive.bytes).markdown).toBe(decode(md.bytes));
      expect(decode(md.bytes)).toContain(source.trimEnd().split("\n").map(s => "    " + s).join("\n"));
      const table = await render({ type, source, format: "mathml" });
      expect(table.mime).toBe("application/mathml+xml");
      const text = decode(table.bytes);
      expect(readMathml(text, 8000).text).toContain(label);
      expect(text.match(/<mtr>/g)).toHaveLength(rows);
    });
  });

  for (const format of Object.keys(meshMime) as (keyof typeof meshMime)[]) {
    test(`${type} to ${format} produces an outline relief with a loss warning`, async () => {
      const out = format === "dxf"
        ? await render({ type, source, format, options: { z: 1 } })
        : await render({ type, source, format });
      expect(out.mime).toBe(meshMime[format]);
      expect(out.warnings.join(" ")).toContain("cannot recover the source");
      const { bytes } = out;
      // The relief uses a disjoint box (12 triangles) for every row.
      const triangles = rows * 12;
      switch (format) {
        case "glb": expect(glbSummary(bytes).triangles).toBe(triangles); break;
        case "stl": expect(triangleCount(readStl(bytes, triangles))).toBe(triangles); break;
        case "3mf": expect(triangleCount(read3mf(bytes, triangles).meshes)).toBe(triangles); break;
        case "usda": expect(triangleCount(readUsda(decode(bytes), triangles).meshes)).toBe(triangles); break;
        case "usdz": expect(triangleCount(readUsdz(bytes, triangles).meshes)).toBe(triangles); break;
        case "dxf": expect(dxfPolylines(bytes)).toBe(rows); break;
        case "prc": expect(sections(bytes)).toHaveLength(6); break;
        case "u3d": {
          const b = Buffer.from(bytes);
          expect(b.readUInt32LE()).toBe(0x443355);
          expect(b.readUInt32LE(b.readUInt32LE(20))).toBe(0xffffff3b);
          break;
        }
      }
    }, 30000);
  }
}
