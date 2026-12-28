import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { check, render, STRUCTURE_SCHEMAS } from "../../src/index.ts";
import { readMdz, writeMdz } from "../../src/mdz/index.ts";
import { writeStoredZip } from "../../src/mesh/zip.ts";
import { tinyPng } from "../support/notebook-images.ts";
import { rejectionOf } from "../support/rejections.ts";
import { validate } from "../support/json-schema.ts";

const encode = (text: string) => new TextEncoder().encode(text);
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const markdown = "# Science\n\nπ = 3.14\n";

test("Markdown to MDZ and back preserves the text and title", async () => {
  const out = await render({ type: "markdown", format: "mdz", source: markdown, options: { title: "Lab" } });
  expect(out.mime).toBe("application/vnd.mdz-container+zip");
  const source = out.bytes;
  expect(await check({ type: "mdz", source })).toEqual({ diagnostics: [] });
  const md = await render({ type: "mdz", source, format: "md" });
  expect(md.bytes).toEqual(encode(markdown));
  const json = JSON.parse(decode((await render({ type: "mdz", source, format: "json" })).bytes));
  expect(json.manifest.document.title).toBe("Lab");
  expect(json.markdown).toBe(markdown);
  expect(json.files[1]).toEqual({ name: "document.md", bytes: encode(markdown).length });
  expect(validate(STRUCTURE_SCHEMAS.mdz, json)).toEqual([]);
  expect(decode((await render({ type: "mdz", source, format: "html" })).bytes)).toContain("Science");
});

test("MDZ preserves source data and embeds local HTML images with relative paths", async () => {
  const image = tinyPng();
  const source = `<img alt="chart" src="data:image/png;base64,${Buffer.from(image).toString("base64")}"><svg width="9" height="6"><rect width="2" height="2"/></svg>`;
  const packed = await render({ type: "html", source, format: "mdz", options: { downloadImages: true } }, { allowNetwork: "none" });
  const file = readMdz(packed.bytes);
  expect(file.markdown).toContain("assets/images/image-1.png");
  expect(file.files.get("assets/images/image-1.png")).toEqual(image);
  expect(file.markdown).toContain("assets/images/image-2.svg");
  expect(file.files.has("assets/images/image-2.svg")).toBe(true);
  const html = await render({ type: "mdz", source: packed.bytes, format: "html" });
  expect(decode(html.bytes)).toContain("data:image/png;base64,");
  const data = { name: "assets/data/β.mtsw", bytes: encode("name: test\n"), mime: "application/yaml" };
  const md = await render({ type: "mdz", source: writeMdz(markdown, { assets: [data] }), format: "md" });
  expect(md.assets).toEqual([data]);
});

for (const [type, file] of [["ipynb", "analysis.ipynb"], ["dmn", "discount.dmn"], ["cad", "plate-bore.json"]] as const) {
  test(`${type} packages the same report as its Markdown writer`, async () => {
    const source = readFileSync(new URL(`../corpus/${type}/${file}`, import.meta.url), "utf8");
    const report = (format: "md" | "mdz") => type === "ipynb"
      ? render({ type, source, format, options: { code: false } })
      : render({ type, source, format });
    const md = await report("md");
    const out = await report("mdz");
    expect(out.warnings).toEqual(md.warnings);
    expect(readMdz(out.bytes).markdown).toBe(decode(md.bytes));
  }, 30000);
}

test("check rejects invalid MDZ and strict pages reject invalid diagrams", async () => {
  expect((await check({ type: "mdz", source: encode("invalid") })).diagnostics[0]?.code).toBe("E_INPUT");
  const source = writeMdz("```dot\ndigraph {\n```");
  const req = { type: "mdz", source, format: "html" } as const;
  expect((await render(req)).warnings.length).toBeGreaterThan(0);
  expect((await rejectionOf(render({ ...req, options: { strict: true } }))).code).toBe("E_INPUT");
  // @ts-expect-error An untyped caller cannot enable a browser in the document reader.
  expect((await rejectionOf(render({ ...req, options: { browser: true } }))).code).toBe("E_INPUT");
  expect((await rejectionOf(render({ ...req, source: "not bytes" }))).code).toBe("E_INPUT");
});

for (const format of ["pdf", "png", "svg", "webp", "jpeg"] as const) {
  test.skipIf(!process.env.SCIENG_BROWSER)(`MDZ draws ${format} in a browser`, async () => {
    const source = writeMdz(markdown);
    const { bytes } = format === "jpeg" || format === "webp"
      ? await render({ type: "mdz", source, format, options: { quality: 72 } }, { allowNetwork: "none" })
      : await render({ type: "mdz", source, format }, { allowNetwork: "none" });
    if (format === "svg") expect(decode(bytes)).toContain("data:image/png;base64,");
    if (format === "jpeg") expect([...bytes.slice(0, 3)]).toEqual([255, 216, 255]);
    if (format === "webp") expect(decode(bytes.slice(8, 12))).toBe("WEBP");
    if (format === "pdf") expect(decode(bytes.slice(0, 5))).toBe("%PDF-");
    if (format === "png") expect(decode(bytes.slice(1, 4))).toBe("PNG");
  }, 30000);
}


test("check reports an incorrect content hash as a source fault", async () => {
  const { files } = readMdz(writeMdz(markdown));
  files.set("document.md", encode("changed"));
  const source = writeStoredZip([...files].map(([name, data]) => ({ name, data })));
  expect((await check({ type: "mdz", source })).diagnostics[0]?.code).toBe("E_INPUT");
  expect((await rejectionOf(render({ type: "mdz", source, format: "md" }))).code).toBe("E_INTEGRITY");
});
