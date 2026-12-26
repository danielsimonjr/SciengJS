import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderWithRegistry } from "../../src/core.ts";
import { DEFAULT_REGISTRY } from "../../src/registry.ts";
import { ISOLATED_CONFIG_DEPS } from "../support/test-registry.ts";

const source = readFileSync(new URL("../corpus/stl/box-binary.stl", import.meta.url));
const request = { type: "stl", source, format: "pdf3d" } as const;

test("a PDF poster needs a browser", async () => {
  await expect(renderWithRegistry(request, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS))
    .rejects.toMatchObject({ code: "E_STAGE_MISSING" });
});

const browser = process.env.SCIENG_BROWSER;
test.skipIf(!browser)("the public PDF contains the model and its poster", async () => {
  const result = await renderWithRegistry(request, { browser, timeoutMs: 60000 }, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  expect(result.mime).toBe("application/pdf");
  const pdf = Buffer.from(result.bytes).toString("latin1");
  expect(pdf).toContain("U3D\0");
  expect(pdf).toContain("/Subtype /Image");
  expect(pdf).toContain("/Subtype /3D");
}, 65000);

test.skipIf(!browser)("the PRC option embeds the standalone model with its poster", async () => {
  const options = { modelFormat: "prc" };
  const result = await renderWithRegistry({ ...request, options }, { browser, timeoutMs: 60000 }, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  const standalone = await renderWithRegistry({ type: "stl", source, format: "prc" }, {}, DEFAULT_REGISTRY, ISOLATED_CONFIG_DEPS);
  const pdf = Buffer.from(result.bytes);
  expect(pdf.includes(standalone.bytes)).toBe(true);
  expect(pdf.includes("/Subtype /PRC")).toBe(true);
  expect(pdf.includes("/Subtype /Image")).toBe(true);
}, 65000);
