import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, test } from "bun:test";
import { render, type SciengConfig } from "../../src/index.ts";

const BUNDLE_DIR = process.env.SCIENG_TEX_BUNDLE_DIR;
if (BUNDLE_DIR === undefined || BUNDLE_DIR === "") {
  console.log("SKIP test/integration/tikz-render.test.ts: SCIENG_TEX_BUNDLE_DIR is not set. It names the folder that `node tools/tex/bundles.mjs pack` wrote.");
}
const run = BUNDLE_DIR ? test : test.skip;
const cache = mkdtempSync(path.join(tmpdir(), "scieng-tikz-cache-"));
afterAll(() => rmSync(cache, { recursive: true, force: true }));

const cfg = (): Partial<SciengConfig> => ({ cacheDir: cache, texBundleUrl: pathToFileURL(BUNDLE_DIR!).href + "/", allowNetwork: "tex-bundles", timeoutMs: 120000 });
const CIRCUIT = "\\begin{circuitikz}\n\\draw (0,0) to[V, l=$V_s$] (0,3) to[R, l=$R_1$] (3,3) to[R, l=$R_2$] (3,0) -- (0,0);\n\\draw (3,3) -- (4,3) node[right] {$V_{out}$};\n\\end{circuitikz}";

describe("render of the tikz type through the bundles", () => {
  run("renders the circuit to svg with glyph paths and no text", async () => {
    const first = await render({ type: "tikz", format: "svg", source: CIRCUIT }, cfg());
    const svg = new TextDecoder().decode(first.bytes);
    console.log(`tikz render: ${svg.length} bytes of SVG, backend ${first.backend}`);
    expect(first.backend).toBe("tex/etex");
    expect((svg.match(/<path\b/g) ?? []).length).toBeGreaterThanOrEqual(10);
    expect(svg).not.toContain("<text");
    const second = await render({ type: "tikz", format: "svg", source: CIRCUIT }, cfg());
    expect(new TextDecoder().decode(second.bytes)).toBe(svg);
    // Two real renders, the first one with a cold engine. The test limit is the time limit of the render (120000 ms), a guard against a hang: no test asserts a time.
  }, 120000);

  run("a diagrams bundle source (tikz-cd) renders from the diagrams bundle", async () => {
    const out = await render({ type: "tikz", format: "svg", source: "\\begin{tikzcd} A \\arrow[r, \"f\"] & B \\end{tikzcd}" }, cfg());
    expect(new TextDecoder().decode(out.bytes)).toContain("<path");
  }, 120000);
});

describe("renders at the same time share one load of each bundle", () => {
  run("three first renders of a source with an extra bundle download that bundle once", async () => {
    const hits = new Map<string, number>();
    const server = createServer((req, res) => {
      const file = path.basename((req.url ?? "").split("?")[0]!);
      hits.set(file, (hits.get(file) ?? 0) + 1);
      let body: Buffer;
      try {
        body = readFileSync(path.join(BUNDLE_DIR!, file));
      } catch {
        res.statusCode = 404;
        res.end();
        return;
      }
      // The wait keeps the first download open while the other workers start. It is a window, not an assertion on time:
      // the count below cannot fail for a long window, and a short window can only hide a second download.
      setTimeout(() => res.end(body), file === "scieng-tex-math.sctb" ? 1500 : 0);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const fresh = mkdtempSync(path.join(tmpdir(), "scieng-tikz-share-"));
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
      const config: Partial<SciengConfig> = { cacheDir: fresh, texBundleUrl: base, allowNetwork: "tex-bundles", timeoutMs: 120000 };
      const source = String.raw`\usepackage{amsmath}\begin{tikzpicture}\node {$\dfrac{a}{b}$};\end{tikzpicture}`;
      const outs = await Promise.all([1, 2, 3].map(() => render({ type: "tikz", format: "svg", source }, config)));
      for (const out of outs) expect(new TextDecoder().decode(out.bytes)).toContain("<path");
      // The URL of this server is new, so no earlier render of the process has loaded from it: each bundle is asked for once.
      // Before the fix each of the three workers asked for the math bundle itself.
      expect(hits.get("scieng-tex-math.sctb")).toBe(1);
      expect(hits.get("scieng-tex-core.sctb")).toBe(1);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      rmSync(fresh, { recursive: true, force: true });
    }
  }, 120000);
});
