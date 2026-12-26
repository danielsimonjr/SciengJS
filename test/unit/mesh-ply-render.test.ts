import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { check, render } from "../../src/index.ts";

const load = (file: string) => readFileSync(new URL(`../corpus/ply/${file}.ply`, import.meta.url));

test("PLY has a check, a summary, a surface and a point cloud", async () => {
  const type = "ply";
  const source = load("square");
  expect((await check({ type, source })).diagnostics).toEqual([]);
  expect((await check({ type, source: load("bad/index") })).diagnostics[0].code).toBe("E_INPUT");
  const json = await render({ type, source, format: "json" });
  expect(JSON.parse(new TextDecoder().decode(json.bytes))).toEqual({ elements: { vertex: 4, face: 1 }, triangles: 2 });
  expect((await render({ type, source, format: "stl" })).bytes.length).toBe(184);
  const cloud = load("points");
  for (const format of ["glb", "html"] as const) expect((await render({ type, source: cloud, format })).bytes.length).toBeGreaterThan(100);
  for (const format of ["stl", "svg", "pdf"] as const) await expect(render({ type, source: cloud, format }, { browser: process.execPath })).rejects.toThrow(/point cloud/);
}, 30000);
