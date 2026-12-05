// Deep nesting of a CAD document. No walk over the document uses the call stack in proportion to the depth: the check
// and the build keep their own stack. A deep document is therefore never a defect of the engine: it renders, or it
// rejects with a typed error (a node count over maxCadNodes is E_LIMIT). A call stack is small and differs by runtime
// and by system, so the tests use depths far over what any stack holds, and one test runs under a small Node stack.
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { render } from "../../src/index.ts";
import { buildCad } from "../../src/mesh/cad-build.ts";
import { checkCadDocument } from "../../src/mesh/cad-document.ts";
import { LIMITS } from "../support/limits.ts";
import { CUBE as cube, deep, DEEP_SHAPES as SHAPES, deepSource, type CadData as Node } from "../support/cad-deep.ts";
import { rejection } from "../support/rejections.ts";

const HUGE = { maxNodes: 1_000_000, maxFacets: 2_000_000 };

describe("the check of a deep document", () => {
  for (const shape of SHAPES) {
    test(`checks ${shape} with 50000 levels and counts each node`, () => {
      const checked = checkCadDocument(deep(shape, 50000), HUGE);
      const perLevel = shape.startsWith("nest") ? 2 : 1;
      expect(checked.nodes).toBe(50000 * perLevel + 1);
    });
  }

  test("checks a boolean node with 70000 children", () => {
    const children = Array.from({ length: 70000 }, () => cube);
    const checked = checkCadDocument({ version: 1, model: { type: "union", children } }, HUGE);
    expect(checked.nodes).toBe(70001);
  });

  test("a node over maxNodes rejects with E_LIMIT in a deep document", () => {
    const error = rejection(() => checkCadDocument(deep("chain", 50000), { maxNodes: 1000, maxFacets: 2_000_000 }));
    expect(error.code).toBe("E_LIMIT");
    expect(error.message).toBe("the document has more than 1000 nodes");
  });

  test("a bad value at the bottom of a deep nest rejects with E_INPUT and its JSON path", () => {
    const depth = 20000;
    const error = rejection(() => checkCadDocument(deep("nest-last", depth, { type: "cube", size: -1 }), HUGE));
    expect(error.code).toBe("E_INPUT");
    expect(error.message).toBe(`model${".children[1]".repeat(depth)}.size must be greater than 0`);
  });

  test("a bad value below a chain of transforms and booleans keeps its JSON path", () => {
    const depth = 10000;
    const error = rejection(() => checkCadDocument(deep("mixed", depth, { type: "sphere", radius: 0 }), HUGE));
    expect(error.code).toBe("E_INPUT");
    let path = "model";
    for (let level = depth - 1; level >= 0; level--) path += level % 2 === 0 ? ".children[0]" : ".child";
    expect(error.message).toBe(`${path}.radius must be greater than 0`);
  });

  test("the first bad node in document order is the one that the error names", () => {
    const first = { type: "cube", size: -1 };
    const second = { type: "sphere", radius: -1 };
    const error = rejection(() => checkCadDocument({ version: 1, model: { type: "union", children: [deep("chain", 30000, first).model, second] } }, HUGE));
    expect(error.message).toBe(`model.children[0]${".children[0]".repeat(30000)}.size must be greater than 0`);
  });

  test("the scale factors above a union reach each child of the union", () => {
    const factor = { type: "scale", factor: 0.0001 };
    const model = { ...factor, child: { ...factor, child: { type: "union", children: [cube, cube] } } };
    const error = rejection(() => checkCadDocument({ version: 1, model }, HUGE));
    expect(error.code).toBe("E_INPUT");
    expect(error.message).toContain("model.child.child.children[0] is scaled to");
  });

  test("the largest reach of the children goes up to the node above, whatever their order", () => {
    const big = { type: "cube", size: 500000 };
    for (const children of [[big, cube], [cube, big]]) {
      const model = { type: "translate", offset: [200000, 0, 0], child: { type: "union", children } };
      const error = rejection(() => checkCadDocument({ version: 1, model }, HUGE));
      expect(error.code).toBe("E_INPUT");
      expect(error.message).toMatch(/^model reaches /);
    }
  });

  test("a measure still passes up through a deep chain: a scale far down bounds the grain and the reach", () => {
    // 3 levels of scale 1000 under a chain of unions: the reach 1 * 1e9 is over the limit of the model.
    const bottom = { type: "scale", factor: 1000, child: { type: "scale", factor: 1000, child: { type: "scale", factor: 1000, child: cube } } };
    const error = rejection(() => checkCadDocument(deep("chain", 20000, bottom), HUGE));
    expect(error.code).toBe("E_INPUT");
    expect(error.message).toContain("reaches");
  });
});

describe("the build of a deep document", () => {
  for (const shape of ["chain", "mixed", "translate", "rotate", "scale", "mirror"] as const) {
    test(`builds ${shape} with 20000 levels to one cube`, async () => {
      const document = checkCadDocument(deep(shape, 20000), HUGE).document;
      const { mesh } = await buildCad(document, HUGE.maxFacets);
      expect(mesh.indices.length / 3).toBe(12);
    });
  }

  test("builds a nest of 300 unions to the union of its cubes", async () => {
    let node: Node = { type: "translate", offset: [0, 0, 0], child: cube };
    for (let level = 1; level <= 300; level++) {
      node = { type: "union", children: [{ type: "translate", offset: [level * 2, 0, 0], child: cube }, node] };
    }
    const document = checkCadDocument({ version: 1, model: node }, HUGE).document;
    const { mesh, volume } = await buildCad(document, HUGE.maxFacets);
    expect(volume).toBeCloseTo(301, 6);
    expect(mesh.indices.length / 3).toBe(301 * 12);
  });

  test("builds a deep document that no check has seen", async () => {
    const document = deep("chain", 50000) as unknown as Parameters<typeof buildCad>[0];
    const { mesh } = await buildCad(document, HUGE.maxFacets);
    expect(mesh.indices.length / 3).toBe(12);
  });
});

describe("the public render of a deep document", () => {
  test("the text generator of the tests writes the same document as the object generator", () => {
    for (const shape of SHAPES) expect(JSON.parse(deepSource(shape, 12))).toEqual(deep(shape, 12));
  });

  test("the JSON parser of the runtime reads a document of 40000 levels", () => {
    expect(() => JSON.parse(deepSource("chain", 20000))).not.toThrow();
  });

  const options = { maxCadNodes: 200000 };
  for (const shape of ["chain", "mixed", "translate"] as const) {
    test(`renders ${shape} with 20000 levels to stl`, async () => {
      const result = await render({ type: "cad", format: "stl", source: deepSource(shape, 20000) }, options);
      expect(result.mime).toBe("model/stl");
      expect(result.bytes.byteLength).toBe(84 + 12 * 50);
    });
  }

  test("a document over the default node limit rejects with E_LIMIT", async () => {
    const error = await render({ type: "cad", format: "stl", source: deepSource("chain", 12000) }).then(
      () => undefined,
      (e: unknown) => e as { code: string; message: string },
    );
    expect(error?.code).toBe("E_LIMIT");
    expect(error?.message).toBe("the document has more than 10000 nodes");
  });
});

describe("a small stack", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const script = join(here, "..", "support", "cad-small-stack.mjs");
  const nodeVersion = spawnSync("node", ["--version"], { encoding: "utf8" });
  const [major = 0, minor = 0] = /^v(\d+)\.(\d+)/.exec(nodeVersion.stdout ?? "")?.slice(1).map(Number) ?? [];
  const canStrip = nodeVersion.status === 0 && (major > 22 || (major === 22 && minor >= 18));
  if (!canStrip) console.log("SKIP the small stack tests of test/unit/cad-deep-nesting.test.ts: Node 22.18 or later is not on the path.");
  const run = (name: string, body: () => void) => (canStrip ? test : test.skip)(name, body, LIMITS.smallStackTestMs);

  /** Runs the script under `node --stack-size=<kb>`. The script prints one JSON line. */
  function underStack(kb: number, kind: string, depth: number): { control: string; ok: boolean; nodes?: number; triangles?: number; error?: string } {
    const started = performance.now();
    const child = spawnSync("node", [`--stack-size=${kb}`, script, kind, String(depth)], { encoding: "utf8", timeout: LIMITS.smallStackChildMs });
    const ms = Math.round(performance.now() - started);
    expect(child.status, `status ${child.status}, signal ${child.signal}, error ${child.error?.message}, after ${ms} ms of ${LIMITS.smallStackChildMs} ms; stderr: ${child.stderr}`).toBe(0);
    return JSON.parse(child.stdout.trim().split("\n").pop()!);
  }

  run("the flag reaches the script: a plain recursion of 5000 calls overflows under 100 KB", () => {
    expect(underStack(100, "control", 5000).control).toBe("RangeError");
    expect(underStack(984, "control", 100).control).toBe("none");
  });

  for (const shape of ["chain", "mixed", "nest-first", "translate"] as const) {
    run(`checks ${shape} with 50000 levels under 100 KB of stack`, () => {
      const result = underStack(100, `check-${shape}`, 50000);
      expect(result.error).toBeUndefined();
      expect(result.ok).toBe(true);
    });
  }

  for (const shape of ["chain", "mixed", "translate"]) {
    run(`builds ${shape} with 20000 levels under 200 KB of stack`, () => {
      const result = underStack(200, `build-${shape}`, 20000);
      expect(result.error).toBeUndefined();
      expect(result.triangles).toBe(12);
    });
  }
});
