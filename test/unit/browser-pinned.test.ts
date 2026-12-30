import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { MERMAID_CDN_URL, MERMAID_FILE, MERMAID_VERSION, PINNED_ASSETS, PLOTLY_CDN_URL, FOURJS_MODULES } from "../../src/browser/pinned.ts";

const ROOT = join(import.meta.dir, "..", "..");

test("the pinned Mermaid version is the exact devDependency of the repository", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { devDependencies: Record<string, string> };
  expect(pkg.devDependencies.mermaid).toBe(MERMAID_VERSION);
});

test("the pinned Mermaid URL names the pinned version and the file that the build copies", () => {
  expect(MERMAID_CDN_URL).toBe(`https://cdn.jsdelivr.net/npm/mermaid@${MERMAID_VERSION}/dist/mermaid.min.js`);
  expect(MERMAID_FILE).toBe("mermaid.min.js");
  const entry = PINNED_ASSETS.find((a) => a.url === MERMAID_CDN_URL);
  expect(entry).toEqual({ url: MERMAID_CDN_URL, file: MERMAID_FILE, mime: "application/javascript" });
});

test("the Mermaid licence ships in assets/licenses and the notices name it", () => {
  const text = readFileSync(join(ROOT, "assets", "licenses", "MIT-mermaid.txt"), "utf8");
  expect(text).toContain("The MIT License (MIT)");
  expect(text).toContain("Knut Sveidqvist");
  const notices = readFileSync(join(ROOT, "THIRD_PARTY_NOTICES.md"), "utf8");
  expect(notices).toContain("assets/licenses/MIT-mermaid.txt");
  expect(existsSync(join(ROOT, "assets", "licenses", "MIT-mermaid.txt"))).toBe(true);
});

test("the build copies the pinned Mermaid file into assets and git ignores the copy", () => {
  const script = readFileSync(join(ROOT, "scripts", "prepare-build.mjs"), "utf8");
  expect(script).toContain("mermaid/dist/mermaid.min.js");
  expect(script).toContain("mermaid.min.js");
  const ignore = readFileSync(join(ROOT, ".gitignore"), "utf8");
  expect(ignore).toContain("assets/mermaid.min.js");
});

test("the pinned SHA-256 equals the hash of the Mermaid build that the build copies", async () => {
  const { MERMAID_SHA256 } = await import("../../src/browser/pinned.ts");
  const { createHash } = await import("node:crypto");
  const { createRequire } = await import("node:module");
  const file = createRequire(import.meta.url).resolve("mermaid/dist/mermaid.min.js");
  expect(createHash("sha256").update(readFileSync(file)).digest("hex")).toBe(MERMAID_SHA256);
}, 30000);

test("a pinned Mermaid file with other bytes rejects with E_INTEGRITY before the browser starts", async () => {
  const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { pathToFileURL } = await import("node:url");
  const { pinnedMermaid } = await import("../../src/mermaid/browser.ts");
  const folder = mkdtempSync(join(tmpdir(), "sciengjs-pinned-"));
  try {
    writeFileSync(join(folder, MERMAID_FILE), "window.mermaid = {};");
    expect(() => pinnedMermaid(pathToFileURL(folder).href + "/")).toThrow(expect.objectContaining({ code: "E_INTEGRITY" }));
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
});

test("the notices name every runtime dependency of the pinned Mermaid build, and the licence texts ship", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "node_modules", "mermaid", "package.json"), "utf8")) as { dependencies: Record<string, string> };
  const bundle = readFileSync(join(ROOT, "assets", "licenses", "mermaid-bundle.txt"), "utf8");
  for (const name of Object.keys(pkg.dependencies).filter((n) => !n.startsWith("@types/"))) {
    expect(bundle).toContain(`==== ${name}@`);
  }
  expect(bundle).toContain("Apache License");
  expect(bundle).toContain("==== dompurify@");
  const notices = readFileSync(join(ROOT, "THIRD_PARTY_NOTICES.md"), "utf8");
  expect(notices).toContain("assets/licenses/mermaid-bundle.txt");
  expect(notices).toContain("MPL-2.0 OR Apache-2.0");
});

const SPEC = join(ROOT, "docs", "superpowers", "specs", "2026-11-01-scieng-engine-design.md");

/** The package name in the jsDelivr URL of a pinned build: `mermaid` for .../npm/mermaid@<version>/... */
const packageOf = (url: string): string => /\/npm\/((?:@[^/]+\/)?[^@/]+)@/.exec(url)![1]!;

test("the design names the libraries of the asset list that the client fulfils: Mermaid and fourJS Math", () => {
  const named = /The list holds the (.+?) builds\./.exec(readFileSync(SPEC, "utf8"));
  expect(named).not.toBeNull();
  const inSpec = named![1]!.split(/,\s*|\s+and\s+/).map((name) => name === "fourJS Math" ? "@danielsimonjr/fourjs-math" : name.toLowerCase()).sort();
  const inCode = [...new Set([...PINNED_ASSETS.map((a) => a.url), ...FOURJS_MODULES.map((m) => m.url)].map(packageOf))].sort();
  expect(inSpec).toEqual(inCode);
});

test("the pages of the engine name only the CDN builds of Mermaid, Plotly and fourJS Math, and the list holds no Plotly file", () => {
  const found = new Set<string>();
  const src = join(ROOT, "src");
  for (const file of readdirSync(src, { recursive: true, encoding: "utf8" })) {
    if (!file.endsWith(".ts")) continue;
    const text = readFileSync(join(src, file), "utf8");
    for (const m of text.matchAll(/https?:\/\/(?:cdn\.jsdelivr\.net\/npm\/((?:@[^/]+\/)?[^@/\s"'`]+)@|(?:unpkg\.com|cdnjs\.cloudflare\.com)\/)/g)) found.add(m[1] ?? m[0]);
  }
  expect([...found].sort()).toEqual(["@danielsimonjr/fourjs-math", "mermaid", "plotly.js-basic-dist-min"]);
  expect(PINNED_ASSETS.map((a) => a.url)).not.toContain(PLOTLY_CDN_URL);
  expect(FOURJS_MODULES.map((m) => m.url)).not.toContain(PLOTLY_CDN_URL);
  const spec = readFileSync(SPEC, "utf8");
  expect(spec).toContain("the list holds no Plotly file");
  expect(spec).toContain("No engine page names a KaTeX build or a WaveDrom build.");
}, 60000);
