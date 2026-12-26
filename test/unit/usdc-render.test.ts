import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { check, render } from "../../src/index.ts";

const load = (path: string) => readFileSync(new URL(`../corpus/${path}`, import.meta.url));
test("a standalone crate and a package root give the same mesh as text", async () => {
  const source = load("usdc/box-quads.usdc");
  const format = "glb";
  const expected = await render({ type: "usda", source: load("usda/box-quads.usda").toString(), format });
  expect((await render({ type: "usdc", source, format })).bytes).toEqual(expected.bytes);
  expect((await render({ type: "usdz", source: load("usdc/binary.usdz"), format })).bytes).toEqual(expected.bytes);
  expect((await check({ type: "usdc", source })).diagnostics).toEqual([]);
  expect((await check({ type: "usdc", source: source.subarray(0, 64) })).diagnostics[0].code).toBe("E_INPUT");
  await expect(render({ type: "usdc", source: "text", format })).rejects.toThrow(/bytes/);
}, 30000);
