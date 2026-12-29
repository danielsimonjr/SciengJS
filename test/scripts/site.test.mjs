import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("the site shows the README example and public exports under the project path", () => {
  const out = mkdtempSync(join(tmpdir(), "sciengjs-site-"));
  const build = () => {
    execFileSync("node", ["scripts/generate-site.mjs", out]);
    return ["index.html", "api/index.html"].map((file) => readFileSync(join(out, file), "utf8"));
  };
  try {
    const [home, api] = build();
    expect(home).toContain("npm install @danielsimonjr/sciengjs");
    expect(home).toContain("sensor -&gt; filter -&gt; controller -&gt; actuator;");
    expect(home).toContain('href="api/"');
    expect(api).toContain('href="../"');
    expect(api).toContain("render&lt;T extends RenderInputType, F extends OutputFormat&gt;");
    expect(api).toContain("Renders one source to the requested format.");
    expect(api).toContain("src/index.ts#L");
    expect(api).toContain("@danielsimonjr/sciengjs/graph");
    expect(api).toContain("<code>dotToSvg</code>");
    expect(api).not.toContain("<code>getCore</code>");
    for (const page of [home, api]) {
      expect(page).toContain('href="https://buymeacoffee.com/danielsimonjr" target="_blank" rel="noopener">Buy me a coffee</a>');
      expect(page).not.toMatch(/(?:href|src)="\/|<script src=/);
    }
    expect(build()).toEqual([home, api]);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 180_000);
