import { describe, expect, test } from "bun:test";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { render } from "../../src/index.ts";
import { inspectPdf, pathOperatorCount } from "../support/pdf-inspect.ts";
import { invariantFaults, PAYLOADS } from "../support/svg-invariant.ts";

const browserPath = process.env.SCIENG_BROWSER ?? "";
const haveBrowser = browserPath !== "" && existsSync(browserPath);

// CI must name a browser and must never skip these tests. Locally a missing browser skips them with a reason.
if (process.env.CI && !haveBrowser) {
  throw new Error(`SCIENG_BROWSER must name an existing browser in CI, got "${browserPath}"`);
}
if (!haveBrowser) {
  console.log(`SVG output safety browser tests skipped: SCIENG_BROWSER is ${browserPath === "" ? "not set" : `not an existing file (${browserPath})`}`);
}

/** A folder under a temporary root that holds the pinned Mermaid file, as the build copies it. */
function assetsWithMermaid(): string {
  const root = mkdtempSync(join(tmpdir(), "sciengjs-safety-assets-"));
  const folder = join(root, "assets");
  mkdirSync(folder, { recursive: true });
  copyFileSync(createRequire(import.meta.url).resolve("mermaid/dist/mermaid.min.js"), join(folder, "mermaid.min.js"));
  return pathToFileURL(folder).href + "/";
}

/** Starts a loopback listener that counts the requests. The caller stops it in the same test. */
async function listener(): Promise<{ url: string; hits: () => number; stop: () => Promise<void> }> {
  let hits = 0;
  const server = http.createServer((_req, res) => {
    hits++;
    res.end("x");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`,
    hits: () => hits,
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describe.skipIf(!haveBrowser)("SVG output safety through the browser stage", () => {
  test("F4: a DOT font name that injects a script draws to pdf with no script run", async () => {
    const net = await listener();
    try {
      const script = `fetch('${net.url}/ran');document.documentElement.innerHTML=''`;
      const source = `digraph { a -> b; n [label=x, fontname="x\\"><script>${script}</script><text a=\\""] }`;
      const out = await render({ type: "dot", format: "pdf", source }, { browser: browserPath, timeoutMs: 90000 });
      expect(out.warnings.filter((w) => w.includes("refused"))).toEqual([]);
      expect(net.hits()).toBe(0);
      // The script empties the page. A page that still draws the graph proves that no script ran.
      expect(pathOperatorCount(inspectPdf(out.bytes))).toBeGreaterThan(0);
    } finally {
      await net.stop();
    }
  }, 120000);

  test("F18: a Mermaid flowchart keeps no remote reference, form or media in its SVG", async () => {
    const net = await listener();
    try {
      const u = net.url;
      const source = [
        "flowchart LR",
        `  A["<img src='${u}/beacon.png'>"] --> B["<div style='background:url(${u}/bg.png)'>bg</div>"]`,
        `  B --> C["<form action='${u}/f'><button>go</button></form>"]`,
        `  C --> D["<a href='javascript:alert(1)'>link</a>"]`,
        `  D --> E["<video src='${u}/v.mp4' poster='${u}/p.png'></video>"]`,
        `  E --> F["<svg><image href='${u}/svgimg.png'/></svg>"]`,
      ].join("\n");
      const out = await render({ type: "mermaid", format: "svg", source }, { browser: browserPath, assetsUrl: assetsWithMermaid(), timeoutMs: 90000 });
      const svg = new TextDecoder().decode(out.bytes);
      expect(svg).not.toContain("127.0.0.1");
      expect(svg).not.toContain("<form");
      expect(svg).not.toContain("<video");
      expect(svg.toLowerCase()).not.toContain("javascript:");
      expect(invariantFaults(svg)).toEqual([]);
      expect(net.hits()).toBe(0);
      expect(svg).toContain("bg");
    } finally {
      await net.stop();
    }
  }, 120000);

  test("legitimate Mermaid browser diagrams keep every element: no sanitiser warning", async () => {
    const assetsUrl = assetsWithMermaid();
    const sources = [
      "flowchart LR\nA[Start] --> B{Choose}\nB -->|yes| C[Done]",
      "gantt\ndateFormat YYYY-MM-DD\ntitle Plan\nsection Work\nDesign :a1, 2026-01-01, 5d\nBuild :after a1, 4d",
      "journey\ntitle My day\nsection Go to work\nMake tea: 5: Me\nGo upstairs: 3: Me, Cat",
      'pie title Pets\n"Dogs" : 386\n"Cats" : 85',
      "erDiagram\nCUSTOMER ||--o{ ORDER : places",
    ];
    for (const source of sources) {
      const out = await render({ type: "mermaid", format: "svg", source }, { browser: browserPath, assetsUrl, timeoutMs: 90000 });
      const head = source.split("\n")[0];
      expect([head, out.warnings]).toEqual([head, []]);
      expect(invariantFaults(new TextDecoder().decode(out.bytes))).toEqual([]);
    }
  }, 300000);

  test("the payload matrix through one Mermaid flowchart: one node per payload", async () => {
    const label = (p: string): string => p.replace(/[\r\n]/g, " ").replace(/"/g, "#quot;");
    const source = "flowchart LR\n" + PAYLOADS.map((p, i) => `  n${i}["${label(p)}"]`).join("\n");
    const out = await render({ type: "mermaid", format: "svg", source }, { browser: browserPath, assetsUrl: assetsWithMermaid(), timeoutMs: 90000 });
    expect(invariantFaults(new TextDecoder().decode(out.bytes))).toEqual([]);
  }, 120000);
});
