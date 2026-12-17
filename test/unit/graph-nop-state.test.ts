// The engine `nop` of Graphviz sets a global flag of its WASM module, and no call clears the flag. With the flag set,
// `neato` reads a fixed position in points, not in inches. A check or a read must not change a later drawing.
import { describe, expect, test } from "bun:test";
import { checkDot, dotToGraph, dotToSvg } from "../../src/graph/dot.ts";

const PINNED = 'graph g { a [pos="0,0!"]; b [pos="3,2!"]; a -- b; }';
const viewBox = async (): Promise<string> => (await dotToSvg(PINNED, undefined, "neato")).svg.match(/viewBox="[^"]*"/)![0];

describe("graphviz nop state", () => {
  test("a check with the engine nop does not change a later neato drawing with fixed positions", async () => {
    const before = await viewBox();
    await checkDot("graph g { a -- b; }");
    expect(await viewBox()).toBe(before);
  });

  test("a read of a graph with the engine nop does not change a later neato drawing with fixed positions", async () => {
    const before = await viewBox();
    await dotToGraph("graph g { a -- b; }");
    expect(await viewBox()).toBe(before);
    expect(Number(before.split(" ")[2])).toBeGreaterThan(216);
  });

  test("the fixed positions are in inches: 3 inches apart is more than 216 points wide", async () => {
    await checkDot("graph g { a -- b; }");
    const width = Number((await viewBox()).split(" ")[2]);
    expect(width).toBeGreaterThan(216);
  });
});
