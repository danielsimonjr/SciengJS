import { describe, expect, test } from "bun:test";
import { packSourceFile, unpackSourceFile, type SourceFormat } from "../../src/interchange/files.ts";
import { LIMITS } from "../../src/limits.ts";
import { readModelFile, type ModelFileFormat } from "../../src/model/index.ts";
import { saveOutline } from "../../src/outline/model.ts";
import { readOutline } from "../../src/outline/rows.ts";
import { BINARY_INPUT_TYPES, INPUT_TYPES, OUTPUT_FORMATS } from "../../src/types.ts";
import { rejection, returned } from "../support/rejections.ts";

const formats = ["model", "scng"] as const;
const path = (format: ModelFileFormat) => format === "model" ? "file.scng.json" : "file.scng";
const binary = new Set<string>([...BINARY_INPUT_TYPES, "png", "jpeg", "webp", "pdf", "pdf3d", "u3d", "prc"]);
const text = "\ufeff\r\n💡 <script>oops()</script> \u0000 \"language\"";
const bytes = new Uint8Array([0, 255, 0, 13, 10, 128]);
const maxBytes = LIMITS.maxSourceBytes.default;

function roundTrip(type: SourceFormat, source: string | Uint8Array, format: ModelFileFormat) {
  const file = returned(() => packSourceFile(type, source, format));
  expect(file.format).toBe(format);
  const result = returned(() => unpackSourceFile(path(format), file.bytes));
  expect(result).toEqual({ type, source, warnings: [] });
}

function code(language: string, text: string) {
  return { type: "doc:code", props: { language, text } };
}

function document(language: string, text: string) {
  const version = { version: "0.1", minVersion: "0.1" };
  return {
    scieng: version,
    vocabularies: { doc: { ...version, id: "doc", required: true } },
    root: { type: "doc:document", props: { title: "SciengJS source v1" }, children: [code(language, text)] },
  };
}

function rejected(doc: unknown) {
  return rejection(() => unpackSourceFile("x.scng.json", JSON.stringify(doc)));
}

describe("source interchange files", () => {
  test("both model representations keep all native and output-only formats", () => {
    const types = new Set<SourceFormat>(INPUT_TYPES);
    for (const format of OUTPUT_FORMATS) if (format !== "model" && format !== "scng") types.add(format);
    expect(types.size).toBe(66);
    for (const type of types) {
      for (const format of formats) {
        if (binary.has(type) || type === "dxf") roundTrip(type, bytes, format);
        if (!binary.has(type)) {
          roundTrip(type, text, format);
          roundTrip(type, new TextEncoder().encode(text), format);
        }
      }
    }
  });

  test("the default is a binary file, and a byte view keeps only its own bytes", () => {
    const file = returned(() => packSourceFile("jpeg", bytes.subarray(1, 3)));
    expect(file.format).toBe("scng");
    expect(file.mime).toBe("application/vnd.scieng.model");
    const decoded = returned(() => readModelFile("image.scng", file.bytes));
    expect(decoded.model).toEqual(document("jpeg+base64", "/wA="));
    expect(decoded.binaryBytes).toBe(0);
    const inline = returned(() => packSourceFile("yaml", text, "model"));
    expect(JSON.parse(new TextDecoder().decode(inline.bytes))).toEqual(document("yaml", text));
    roundTrip("json", "", "model");
    roundTrip("webp", new Uint8Array(), "scng");
  });

  test("source packing is inert and independent of syntax, paths and network resources", () => {
    roundTrip("lean", "import Missing\n#eval 1\n/- unfinished", "scng");
    roundTrip("html", '<img src="https://example.invalid/pic.png">', "model");
    roundTrip("yaml", "---\n!unsupported", "model");
    const doc = document("md", "# Head\n");
    expect(returned(() => unpackSourceFile("doc.SCNG.JSON", JSON.stringify(doc)))).toEqual({
      type: "md", source: "# Head\n", warnings: [],
    });
  });

  test("invalid UTF-8, unpaired surrogates, wrong input kinds and unknown formats are refused", () => {
    for (const type of binary) {
      expect(rejection(() => packSourceFile(type as SourceFormat, "")).code).toBe("E_INPUT");
    }
    for (const type of ["lean", "yaml", "md", "svg", "json", "dot"] as const) {
      expect(rejection(() => packSourceFile(type, bytes)).code).toBe("E_INPUT");
      expect(rejection(() => packSourceFile(type, "\ud800")).code).toBe("E_INPUT");
      expect(rejected(document(type + "+base64", "/w==")).code).toBe("E_INPUT");
    }
    for (const name of ["scng", "model", "constructor", "other"]) {
      expect(rejection(() => packSourceFile(name as SourceFormat, text)).code).toBe("E_UNSUPPORTED");
      expect(rejected(document(name + "+base64", "AA==")).code).toBe("E_UNSUPPORTED");
    }
    expect(rejection(() => packSourceFile("html", {} as string)).code).toBe("E_INPUT");
    expect(rejection(() => unpackSourceFile(null as unknown as string, bytes)).code).toBe("E_INPUT");
    expect(rejection(() => unpackSourceFile("a.scng.json", {} as string)).code).toBe("E_INPUT");
    expect(rejection(() => unpackSourceFile("x.json", text)).code).toBe("E_UNSUPPORTED");
    expect(rejection(() => packSourceFile("md", "", "xml" as ModelFileFormat)).code).toBe("E_UNSUPPORTED");
    expect(rejected(document("png", "not bytes")).code).toBe("E_INPUT");
  });

  test("base64 is canonical, including the last bits and the chunk boundaries", () => {
    for (const encoded of ["@@", "ZA", "ZA=", "ZA===", "Z A==", "ZA==\n", "ZB==", "ZAF=", "_w==", "Z!A==", "ZA==AA=="]) {
      expect(rejected(document("png+base64", encoded)).code, encoded).toBe("E_INPUT");
    }
    for (const extra of [code("png+base64", ""), code("png+base64", "ZA=="), code("jpeg+base64", "ZA==")]) {
      const doc = document("png+base64", "YWJj");
      doc.root.children.push(extra);
      expect(rejected(doc).code).toBe("E_INPUT");
    }
  });

  test("a different model or any extra metadata cannot silently lose data", () => {
    const doc = document("html", "x");
    const { root } = doc;
    expect(rejected({ ...doc, root: { ...root, props: { title: "Other" } } }).code).toBe("E_UNSUPPORTED");
    for (const changed of [
      { ...doc, source: { type: "html", bytes: 1 } },
      { ...doc, vocabularies: { doc: { ...doc.vocabularies.doc, required: false } } },
      { ...doc, root: { ...root, id: "X" } },
      { ...doc, root: { ...root, children: [] } },
      { ...doc, root: { ...root, children: [...root.children, code("html", "")] } },
      { ...doc, root: { ...root, children: [{ ...root.children[0], id: "x" }] } },
      { ...doc, root: { ...root, children: [{ type: "doc:code", props: { language: "html" } }] } },
      { ...doc, root: { ...root, children: [{ type: "doc:paragraph", props: { text: "x" } }] } },
    ]) expect(rejected(changed).code).toBe("E_INPUT");
  });

  test("the two existing outline writers require an exact matching outline", () => {
    for (const [type, original] of [["lean", "import Init\ndef 名 := 1\n"], ["yaml", "flag: true\n"]] as const) {
      const outline = readOutline(type, original);
      for (const format of formats) {
        const file = saveOutline(outline, original, format);
        expect(returned(() => unpackSourceFile(path(format), file.bytes))).toEqual({ type, source: original, warnings: [] });
      }
      const doc = document(type, original);
      doc.root.props.title = type === "lean" ? "Lean 4 module" : "YAML document";
      doc.root.children.push(code("json", "{}"));
      expect(rejected(doc).code).toBe("E_INPUT");
      doc.root.children[1] = code("json", JSON.stringify(outline));
      doc.root.children.push(code("json", "extra"));
      expect(rejected(doc).code).toBe("E_INPUT");
    }
  });

  test("the byte limit applies to the original data across all four parts", () => {
    for (const large of [new Uint8Array(maxBytes + 1), "λ".repeat(maxBytes / 2 + 1)]) {
      expect(rejection(() => packSourceFile("dxf", large))).toMatchObject({ code: "E_LIMIT", limit: "maxSourceBytes" });
    }
    const split = 3 * 2 ** 20;
    const budget = maxBytes;
    const input = new Uint8Array(budget);
    input[split - 1] = 4;
    input[split] = 5;
    input[budget - 1] = 6;
    const file = returned(() => packSourceFile("glb", input, "model"));
    const doc = JSON.parse(new TextDecoder().decode(file.bytes));
    expect(doc.root.children).toHaveLength(4);
    expect(doc.root.children[0].props.text).toHaveLength(4 * split / 3);
    const value = returned(() => unpackSourceFile("scene.scng.json", file.bytes));
    expect(value.source).toBeInstanceOf(Uint8Array);
    expect(Buffer.from(value.source).equals(input)).toBe(true);
    expect(rejection(() => packSourceFile("glb", new Uint8Array(budget + 1)))).toMatchObject({
      code: "E_LIMIT", limit: "maxSourceBytes",
    });
    doc.root.children[3].props.text = "AAAA" + doc.root.children[3].props.text;
    expect(rejected(doc)).toMatchObject({ code: "E_LIMIT", limit: "maxSourceBytes" });
  }, 15000);
});

test("an oversized derived view leaves a recoverable source with a warning", () => {
  const source = "title: " + "A".repeat(maxBytes / 2);
  const view = readOutline("yaml", source);
  const file = saveOutline(view, source, "model");
  expect(file.warnings?.join(" ")).toContain("Only the source fits");
  const restored = unpackSourceFile("source.scng.json", file.bytes);
  expect(restored.type).toBe("yaml");
  expect(restored.source).toBe(source);
  expect(readOutline("yaml", String(restored.source))).toEqual(view);
}, 30000);
