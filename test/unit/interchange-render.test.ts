import { expect, test } from "bun:test";
import { packSourceFile, render, renderAll, unpackSourceFile } from "../../src/index.ts";
import { renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";
import { readModelFile } from "../../src/model/index.ts";

const dot = "digraph { saved -> restored }";
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

for (const type of ["scng", "model"] as const) {
  test(type + " renders the stored graph through the same engine and applies its options", async () => {
    const archived = await render({ type: "dot", source: dot, format: type });
    const source = type === "model" ? decode(archived.bytes) : archived.bytes;
    const direct = await render({ type: "dot", source: dot, format: "svg" });
    const result = await render({ type, source, format: "svg" });
    expect(decode(result.bytes)).toEqual(decode(direct.bytes));
    expect(result.mime).toBe("image/svg+xml");
    expect(result.backend).toBe(direct.backend);
    await expect(render({ type, source, format: "svg", options: { invented: true } })).rejects.toMatchObject({ code: "E_INPUT" });
    await expect(render({ type, source, format: "stl" })).rejects.toMatchObject({ code: "E_UNSUPPORTED" });
    await expect(renderWithRegistry({ type, source, format: "pdf" }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS)).rejects.toMatchObject({ code: "E_STAGE_MISSING" });
    await expect(render({ type, source, format: "json" }, { maxSourceBytes: 4 })).rejects.toMatchObject({ code: "E_LIMIT" });
  });

  test(type + " applies options for extracted text bytes, conversion and batches", async () => {
    const bytes = new TextEncoder().encode("\ufeff" + dot);
    const source = packSourceFile("dot", bytes, type).bytes;
    const [image, bad, saved] = await renderAll([
      { type, source, format: "png", options: { scale: 0.5 } },
      { type, source, format: "png", options: { scale: -1 } },
      { type, source, format: "scng" },
    ]);
    expect(image.ok && image.result.mime).toBe("image/png");
    expect(!bad.ok && bad.error.code).toBe("E_INPUT");
    if (!saved.ok) throw saved.error;
    expect(unpackSourceFile("graph.scng", saved.result.bytes).source).toEqual(bytes);
    const back = await render({ type: "scng", source: saved.result.bytes, format: "model" });
    expect(readModelFile("graph.scng.json", back.bytes).model.root.type).toBe("doc:document");
    await expect(render({ type, source, format: "model", options: { scale: 1 } })).rejects.toMatchObject({ code: "E_INPUT" });
  });

  test(type + " gives geometry and round-trips Lean and YAML documents", async () => {
    const cad = JSON.stringify({ version: 1, model: { type: "cube", size: [10, 20, 30] } });
    const source = (await render({ type: "cad", source: cad, format: type })).bytes;
    const stl = await render({ type, source, format: "stl" });
    expect(stl.mime).toBe("model/stl");
    const mesh = (await render({ type: "stl", source: stl.bytes, format: type })).bytes;
    expect(decode((await render({ type, source: mesh, format: "glb" })).bytes.slice(0, 4))).toBe("glTF");
    for (const [input, text] of [["lean", "def n : Nat := 5"], ["yaml", "values: [null, 1]"]] as const) {
      const file = await render({ type: input, source: text, format: type });
      const view = await render({ type, source: file.bytes, format: "json" });
      expect(JSON.parse(decode(view.bytes)).schema).toBe(input);
    }
  });

  test(type + " cannot render an output-only file or use stored options", async () => {
    const image = packSourceFile("svg", "<svg/>", type);
    await expect(render({ type, source: image.bytes, format: "svg" })).rejects.toMatchObject({ code: "E_UNSUPPORTED" });
    const file = packSourceFile("dot", dot, "model");
    const data = JSON.parse(decode(file.bytes));
    data.root.props.allowNetwork = "all";
    await expect(render({ type: "model", source: JSON.stringify(data), format: "svg" })).rejects.toMatchObject({ code: "E_INPUT" });
  });
}

test("invalid files and data kinds fail before dispatch", async () => {
  for (const [type, source] of [["model", "{}"], ["scng", "{}"], ["scng", new Uint8Array(4)]] as const) {
    await expect(render({ type, source, format: "svg" })).rejects.toMatchObject({ code: "E_INPUT" });
  }
});

test("an ASCII DXF export stored as bytes renders as text and stays byte-exact on recovery", async () => {
  const cad = JSON.stringify({ version: 1, model: { type: "cube", size: 8 } });
  const dxf = await render({ type: "cad", source: cad, format: "dxf" });
  const { bytes } = packSourceFile("dxf", dxf.bytes);
  const view = await render({ type: "scng", source: bytes, format: "svg" });
  expect(decode(view.bytes)).toContain("<svg");
  expect(unpackSourceFile("part.scng", bytes).source).toEqual(dxf.bytes);
  const invalid = packSourceFile("dxf", Uint8Array.of(255));
  await expect(render({ type: "scng", source: invalid.bytes, format: "svg" })).rejects.toMatchObject({ code: "E_INPUT" });
});

test("model input and container output reserve array memory before starting a worker", async () => {
  const file = packSourceFile("dot", dot);
  for (const request of [
    { type: "dot", source: dot, format: "scng" },
    { type: "scng", source: file.bytes, format: "model" },
    { type: "scng", source: file.bytes, format: "svg" },
  ] as const) {
    await expect(render(request, { maxMemoryMb: 16 })).rejects.toMatchObject({ code: "E_LIMIT", limit: "maxMemoryMb" });
  }
});
